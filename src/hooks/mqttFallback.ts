/**
 * Minimal, zero-dependency MQTT 3.1.1 over WebSocket client.
 * Loaded lazily ONLY when running on static hosting (e.g., Cloudflare Pages)
 * where same-origin `/ws` Node server is unavailable.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function encodeRemainingLength(length: number): number[] {
  const bytes: number[] = [];
  let x = length;
  do {
    let encodedByte = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) encodedByte |= 128;
    bytes.push(encodedByte);
  } while (x > 0);
  return bytes;
}

export function decodeRemainingLength(buf: Uint8Array, offset: number): { value: number; bytesRead: number } | null {
  let multiplier = 1;
  let value = 0;
  let bytesRead = 0;
  while (offset + bytesRead < buf.length && bytesRead < 4) {
    const encodedByte = buf[offset + bytesRead];
    value += (encodedByte & 127) * multiplier;
    bytesRead += 1;
    if ((encodedByte & 128) === 0) {
      return { value, bytesRead };
    }
    multiplier *= 128;
  }
  return null;
}

function encodeUtf8Field(str: string): Uint8Array {
  const bytes = textEncoder.encode(str);
  const out = new Uint8Array(2 + bytes.length);
  out[0] = (bytes.length >> 8) & 0xff;
  out[1] = bytes.length & 0xff;
  out.set(bytes, 2);
  return out;
}

export function buildConnectPacket(clientId: string, keepAliveSec = 30): Uint8Array {
  const protoName = encodeUtf8Field('MQTT');
  const clientField = encodeUtf8Field(clientId);
  // Variable header: protoName(6) + level(1)=4 + flags(1)=0x02(CleanSession) + keepAlive(2)
  const varHeaderLen = protoName.length + 4;
  const remaining = varHeaderLen + clientField.length;
  const remBytes = encodeRemainingLength(remaining);
  const packet = new Uint8Array(1 + remBytes.length + remaining);
  let p = 0;
  packet[p++] = 0x10; // CONNECT
  for (const b of remBytes) packet[p++] = b;
  packet.set(protoName, p);
  p += protoName.length;
  packet[p++] = 0x04; // MQTT 3.1.1
  packet[p++] = 0x02; // Clean session
  packet[p++] = (keepAliveSec >> 8) & 0xff;
  packet[p++] = keepAliveSec & 0xff;
  packet.set(clientField, p);
  return packet;
}

export function buildSubscribePacket(packetId: number, topics: string[]): Uint8Array {
  const encodedTopics = topics.map((t) => encodeUtf8Field(t));
  const payloadLen = encodedTopics.reduce((sum, arr) => sum + arr.length + 1, 0);
  const remaining = 2 + payloadLen;
  const remBytes = encodeRemainingLength(remaining);
  const packet = new Uint8Array(1 + remBytes.length + remaining);
  let p = 0;
  packet[p++] = 0x82; // SUBSCRIBE (QoS 1 required by spec)
  for (const b of remBytes) packet[p++] = b;
  packet[p++] = (packetId >> 8) & 0xff;
  packet[p++] = packetId & 0xff;
  for (const arr of encodedTopics) {
    packet.set(arr, p);
    p += arr.length;
    packet[p++] = 0x00; // Requested QoS 0
  }
  return packet;
}

export function buildPublishPacket(topic: string, payload: string, retain = false): Uint8Array {
  const topicField = encodeUtf8Field(topic);
  const payloadBytes = textEncoder.encode(payload);
  const remaining = topicField.length + payloadBytes.length;
  const remBytes = encodeRemainingLength(remaining);
  const packet = new Uint8Array(1 + remBytes.length + remaining);
  let p = 0;
  packet[p++] = retain ? 0x31 : 0x30; // PUBLISH QoS 0
  for (const b of remBytes) packet[p++] = b;
  packet.set(topicField, p);
  p += topicField.length;
  packet.set(payloadBytes, p);
  return packet;
}

export interface ParsedMqttPacket {
  type: number;
  topic?: string;
  payload?: string;
}

export function parseMqttPackets(buffer: Uint8Array): { packets: ParsedMqttPacket[]; remainder: Uint8Array } {
  const packets: ParsedMqttPacket[] = [];
  let offset = 0;
  while (offset + 2 <= buffer.length) {
    const headerByte = buffer[offset];
    const packetType = headerByte >> 4;
    const qos = (headerByte >> 1) & 0x03;
    const rem = decodeRemainingLength(buffer, offset + 1);
    if (!rem) break;
    const totalLen = 1 + rem.bytesRead + rem.value;
    if (offset + totalLen > buffer.length) break;

    const bodyStart = offset + 1 + rem.bytesRead;
    const bodyEnd = offset + totalLen;

    if (packetType === 3) {
      // PUBLISH
      if (bodyStart + 2 <= bodyEnd) {
        const topicLen = (buffer[bodyStart] << 8) | buffer[bodyStart + 1];
        const topicEnd = bodyStart + 2 + topicLen;
        const payloadStart = topicEnd + (qos > 0 ? 2 : 0);
        if (payloadStart <= bodyEnd) {
          const topic = textDecoder.decode(buffer.subarray(bodyStart + 2, topicEnd));
          const payload = textDecoder.decode(buffer.subarray(payloadStart, bodyEnd));
          packets.push({ type: packetType, topic, payload });
        }
      }
    } else {
      packets.push({ type: packetType });
    }
    offset += totalLen;
  }
  return { packets, remainder: buffer.subarray(offset) };
}

export interface MqttRelayClient {
  publish: (topic: string, payload: unknown, retain?: boolean) => boolean;
  subscribe: (topics: string[]) => void;
  close: () => void;
  isConnected: () => boolean;
}

const DEFAULT_MQTT_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

export function createMqttRelayClient(opts: {
  clientId: string;
  onConnect: () => void;
  onMessage: (topic: string, data: unknown) => void;
  onClose: () => void;
}): MqttRelayClient {
  let brokerIdx = 0;
  let ws: WebSocket | null = null;
  let connected = false;
  let closedByUser = false;
  let nextPacketId = 1;
  let pingTimer: number | null = null;
  let pendingBuf = new Uint8Array(0);
  const pendingSubs = new Set<string>();

  const clearTimers = () => {
    if (pingTimer !== null) {
      window.clearInterval(pingTimer);
      pingTimer = null;
    }
  };

  const sendBytes = (bytes: Uint8Array): boolean => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(bytes.slice().buffer);
      return true;
    } catch {
      return false;
    }
  };

  const connectBroker = () => {
    if (closedByUser) return;
    const url = DEFAULT_MQTT_BROKERS[brokerIdx % DEFAULT_MQTT_BROKERS.length];
    pendingBuf = new Uint8Array(0);

    try {
      ws = new WebSocket(url, 'mqtt');
    } catch {
      opts.onClose();
      return;
    }
    ws.binaryType = 'arraybuffer';

    ws.onopen = () => {
      sendBytes(buildConnectPacket(opts.clientId, 30));
    };

    ws.onmessage = (ev) => {
      if (!(ev.data instanceof ArrayBuffer)) return;
      const chunk = new Uint8Array(ev.data);
      const merged = new Uint8Array(pendingBuf.length + chunk.length);
      merged.set(pendingBuf, 0);
      merged.set(chunk, pendingBuf.length);

      const { packets, remainder } = parseMqttPackets(merged);
      pendingBuf = new Uint8Array(remainder);

      for (const pkt of packets) {
        if (pkt.type === 2) {
          // CONNACK
          connected = true;
          if (pendingSubs.size > 0) {
            sendBytes(buildSubscribePacket(nextPacketId++, Array.from(pendingSubs)));
          }
          clearTimers();
          pingTimer = window.setInterval(() => {
            sendBytes(new Uint8Array([0xc0, 0x00])); // PINGREQ
          }, 22000);
          opts.onConnect();
        } else if (pkt.type === 3 && pkt.topic && pkt.payload) {
          try {
            opts.onMessage(pkt.topic, JSON.parse(pkt.payload));
          } catch {
            // ignore non-json message
          }
        }
      }
    };

    ws.onclose = () => {
      clearTimers();
      const wasConnected = connected;
      connected = false;
      if (closedByUser) return;
      if (!wasConnected && brokerIdx < DEFAULT_MQTT_BROKERS.length - 1) {
        brokerIdx += 1;
        connectBroker();
      } else {
        opts.onClose();
      }
    };
  };

  connectBroker();

  return {
    publish(topic, payload, retain = false) {
      if (!connected) return false;
      return sendBytes(buildPublishPacket(topic, JSON.stringify(payload), retain));
    },
    subscribe(topics) {
      topics.forEach((t) => pendingSubs.add(t));
      if (connected && topics.length > 0) {
        sendBytes(buildSubscribePacket(nextPacketId++, topics));
      }
    },
    close() {
      closedByUser = true;
      clearTimers();
      if (ws) {
        try {
          if (ws.readyState === WebSocket.OPEN) {
            ws.send(new Uint8Array([0xe0, 0x00])); // DISCONNECT
          }
          ws.onclose = null;
          ws.close();
        } catch {
          // ignore
        }
        ws = null;
      }
      connected = false;
    },
    isConnected() {
      return connected;
    },
  };
}
