import type { ComboDef, EventCard, RoleActType, RoleCategory, RoleDef, Faction } from './types';

type RawRoleTuple = [
  id: string,
  name: string,
  team: Faction,
  category: RoleCategory,
  defaultCount: number,
  order: number,
  act: RoleActType,
  score: number,
  desc: string,
];

const RAW_ROLES: RawRoleTuple[] = [
  // Phe Dân Làng
  ['danlang', 'Dân làng', 'villager', 'villager', 3, 99, 'none', 1, 'Không có tính năng đặc biệt, tham gia thảo luận và biểu quyết tìm Sói vào ban ngày.'],
  ['tientri', 'Tiên tri', 'villager', 'villager', 1, 25, 'seer', 7, 'Mỗi đêm chỉ tay vào một người để biết người đó có phải Ma sói hay không.'],
  ['baove', 'Bảo vệ', 'villager', 'villager', 1, 10, 'guard', 3, 'Mỗi đêm chọn một người khác nhau để bảo vệ khỏi vết cắn trong đêm đó (được chọn bản thân).'],
  ['phuthuy', 'Phù thủy', 'villager', 'villager', 1, 22, 'witch', 4, 'Sở hữu một bình cứu và một bình độc, có thể sử dụng cả hai trong cùng một đêm.'],
  ['thosan', 'Thợ săn', 'villager', 'villager', 1, 8, 'passive', 3, 'Khi thiệt mạng, lập tức được nhắm bắn kéo theo một người chơi khác.'],
  ['tientritapsu', 'Tiên tri tập sự', 'villager', 'villager', 0, 26, 'apprentice', 4, 'Nếu Tiên tri chính qua đời, Tiên tri tập sự kế thừa quyền năng soi từ đêm tiếp theo.'],
  ['tientrihaoquang', 'Tiên tri hào quang', 'villager', 'villager', 0, 28, 'aura', 3, 'Mỗi đêm tìm kiếm người chơi có chức năng đặc biệt (không phải Dân thường hay Sói thường).'],
  ['cupid', 'Thần tình yêu', 'villager', 'villager', 0, 2, 'cupid', -3, 'Đêm đầu tiên ghép đôi hai người yêu nhau. Nếu một người chết, người kia chết theo.'],
  ['conbenh', 'Người bệnh', 'villager', 'villager', 0, 8, 'passive', 3, 'Nếu bị Sói cắn, đàn Sói sẽ bị ốm và mất lượt cắn vào đêm tiếp theo.'],
  ['honma', 'Con ma', 'villager', 'villager', 0, 8, 'passive', 2, 'Tự động qua đời cuối đêm đầu tiên; các đêm sau viết một chữ cái làm gợi ý cho dân làng.'],
  ['danngoc', 'Thằng ngốc', 'villager', 'villager', 0, 8, 'passive', 2, 'Theo luật bắt buộc phải luôn biểu quyết treo cổ trong phiên phán quyết sinh tử.'],
  ['hoitamdiem', 'Sinh đôi', 'villager', 'villager', 0, 3, 'ally', 2, 'Đêm đầu tiên mở mắt nhận diện những người Sinh đôi cùng phe với mình.'],
  ['thitruong', 'Thị trưởng', 'villager', 'villager', 0, 8, 'passive', 2, 'Lá phiếu biểu quyết ban ngày và sinh tử của Thị trưởng được tính là 2 phiếu.'],
  ['bagia', 'Phù thủy già', 'villager', 'villager', 0, 38, 'mute', 1, 'Mỗi đêm chọn một người phải rời khỏi làng vào ngày mai: cấm phát biểu và cấm bỏ phiếu.'],
  ['yeuhoabinh', 'Người yêu hòa bình', 'villager', 'villager', 0, 8, 'passive', -1, 'Theo luật bắt buộc phải luôn biểu quyết tha mạng trong phiên phán quyết sinh tử.'],
  ['thamtu', 'Thám tử (P.I.)', 'villager', 'villager', 0, 27, 'pi', 3, 'Một lần duy nhất trong ván: soi một người cùng hai người ngồi sát cạnh xem có ít nhất một Ma sói không.'],
  ['thaytu', 'Thầy tu', 'villager', 'villager', 0, 9, 'priest', 3, 'Một lần duy nhất trong ván: ban phước bảo vệ một người bất tử trong đêm đó.'],
  ['hoangtu', 'Hoàng tử', 'villager', 'villager', 0, 8, 'passive', 3, 'Miễn nhiễm treo cổ; khi bị biểu quyết treo sẽ lật bài và kết thúc ngay phiên treo cổ hôm đó.'],
  ['nguoiphuphep', 'Người phù phép', 'villager', 'villager', 0, 37, 'mute', 1, 'Mỗi đêm chỉ định một người bị câm vào ngày hôm sau (không được nói, vẫn được bỏ phiếu).'],
  ['nguoicungcoi', 'Người cứng cỏi', 'villager', 'villager', 0, 8, 'passive', 3, 'Nếu bị Sói cắn sẽ cầm cự qua ngày hôm sau và chỉ qua đời vào cuối đêm kế tiếp.'],
  ['kepharoi', 'Kẻ phá rối', 'villager', 'villager', 0, 39, 'trouble', -3, 'Một lần duy nhất trong ván kích hoạt hai lượt biểu quyết treo cổ vào ngày hôm sau.'],
  ['nguoilaisoi', 'Người hóa sói (Lycan)', 'villager', 'villager', 0, 8, 'passive', -1, 'Thuộc phe Dân làng nhưng mang dòng máu Sói nên Tiên tri soi ra kết quả là Ma sói.'],
  ['onggia', 'Ông già', 'villager', 'villager', 0, 8, 'passive', 0, 'Tự động qua đời vào đêm thứ X (X bằng số lượng Ma sói đang sống cộng 1).'],

  // Dân Làng Mở Rộng
  ['tientribian', 'Tiên tri bí ẩn', 'villager', 'character', 0, 29, 'mystic', 6, 'Mỗi đêm biết chính xác tên chức năng của một người chơi được chỉ định.'],
  ['nuthosan', 'Nữ thợ săn', 'villager', 'character', 0, 40, 'shoot', 3, 'Một lần duy nhất trong ván được bắn hạ một mục tiêu vào ban đêm.'],
  ['nguoikhampha', 'Kẻ khám phá', 'villager', 'character', 0, 41, 'revealer', 4, 'Mỗi đêm chỉ vào một người: nếu là Ma sói thì người đó chết, ngược lại bản thân thiệt mạng.'],
  ['nhatinhthanhoc', 'Nhà tinh thần học', 'villager', 'character', 0, 30, 'mentalist', 6, 'Mỗi đêm chỉ định hai người chơi để biết họ có thuộc cùng phe hay không.'],
  ['beholder', 'Kẻ si mê', 'villager', 'character', 0, 4, 'beholder', 2, 'Đêm đầu tiên được biết chính xác ai là Tiên tri để hỗ trợ bảo vệ.'],
  ['kematngu', 'Mất ngủ', 'villager', 'character', 0, 50, 'insomniac', 3, 'Cuối mỗi đêm biết ít nhất một trong hai người ngồi sát cạnh mình có thức dậy đêm nay không.'],
  ['leprechaun', 'Yêu tinh', 'villager', 'character', 0, 15, 'redirect', 5, 'Biết nạn nhân của Sói và có quyền chuyển hướng vết cắn sang người sống ngồi sát bên trái hoặc phải.'],
  ['gialang', 'Già làng', 'villager', 'character', 0, 8, 'passive', 3, 'Cần bị Sói cắn 2 lần mới chết; nếu bị phe Dân giết nhầm thì toàn bộ Dân làng mất kỹ năng đặc biệt.'],
  ['ketudao', 'Thiếu nữ', 'villager', 'character', 0, 8, 'passive', 3, 'Có quyền đứng ra hy sinh chịu treo cổ thay cho người bị kết án trong phiên biện hộ.'],
  ['kecuopthoigian', 'Kẻ cướp thời gian', 'villager', 'character', 0, 8, 'passive', 1, 'Khi đứng trên giàn biện hộ có 60 giây phát biểu thay vì 30 giây tiêu chuẩn.'],
  ['nubatuoc', 'Bá tước', 'villager', 'character', 0, 4, 'count', 5, 'Đêm đầu tiên nhận biết số lượng Ma sói nằm ở mỗi nửa vòng tròn ngôi làng.'],

  // Phe Ma Sói
  ['soi', 'Ma sói', 'wolf', 'wolf', 2, 12, 'wolf', -6, 'Thức dậy cùng bầy đàn và thống nhất chọn một nạn nhân để cắn mỗi đêm.'],
  ['kephanboi', 'Kẻ phản bội', 'wolf', 'wolf', 0, 5, 'minion', -6, 'Biết mặt toàn bộ đàn Sói vào đêm đầu tiên, thắng cùng Sói nhưng Tiên tri soi ra Dân làng.'],
  ['phapsusoi', 'Pháp sư sói', 'wolf', 'wolf', 0, 31, 'sorceress', -3, 'Thuộc phe Sói, mỗi đêm đi tìm Tiên tri; Tiên tri soi ra người bình thường.'],
  ['soicodon', 'Sói cô đơn', 'wolf', 'wolf', 0, 12, 'wolf', -5, 'Thức dậy cùng đàn Sói nhưng chỉ thắng nếu là người cuối cùng duy nhất sống sót.'],
  ['soicon', 'Sói con', 'wolf', 'wolf', 0, 12, 'wolf', -8, 'Nếu bị tiêu diệt, đàn Sói được quyền cắn thêm một nạn nhân vào đêm ngay sau đó.'],
  ['soidaukho', 'Sói tuyết', 'wolf', 'wolf', 0, 6, 'idol', -4, 'Đêm đầu chọn một bạn đồng hành; nếu một trong hai chết, người còn lại cũng chết theo.'],
  ['soianchay', 'Sói ăn chay', 'wolf', 'wolf', 0, 12, 'wolf', -3, 'Thức dậy cùng Sói nhưng nếu chỉ còn một mình thì không thể cắn ai.'],
  ['nanhsoi', 'Nanh sói', 'wolf', 'wolf', 0, 12, 'wolf', -5, 'Đêm đầu nhận diện đàn Sói rồi ngủ yên; chỉ thức dậy cắn khi tất cả Sói khác đã chết.'],
  ['chonwolverine', 'Chó sói (Wolverine)', 'wolf', 'wolf', 0, 12, 'wolf', -4, 'Nếu ngồi gần nạn nhân nhất trong bầy Sói, Quản trò sẽ phát ra tiếng kim loại báo hiệu vào sáng hôm sau.'],
  ['soitrum', 'Sói trùm', 'wolf', 'wolf', 0, 13, 'bigbad', -8, 'Cho phép bầy Sói cắn thêm một nạn nhân mỗi đêm cho tới khi có Ma sói đầu tiên thiệt mạng.'],
  ['soidaudan', 'Sói Alpha', 'wolf', 'wolf', 0, 12, 'wolf', -7, 'Một lần duy nhất trong ván biến nạn nhân đầu tiên bị cắn thành Ma sói thay vì giết chết.'],
  ['wolfman', 'Người sói (Wolf-Man)', 'wolf', 'wolf', 0, 12, 'wolf', -9, 'Thuộc phe Ma sói và đi săn cùng đàn nhưng Tiên tri soi ra là người bình thường.'],
  ['soichiembao', 'Sói chiêm bao', 'wolf', 'wolf', 0, 8, 'passive', -5, 'Ngủ yên và chỉ bắt đầu thức dậy cùng đàn Sói sau khi có ít nhất một Ma sói bị loại.'],
  ['soituoiteen', 'Sói tuổi teen', 'wolf', 'wolf', 0, 12, 'wolf', -5, 'Đi săn cùng đàn Sói; bắt buộc phải nói cụm từ "Ma sói" mỗi ngày nếu không sẽ bị loại.'],

  // Đổi Phe & Phe Thứ 3
  ['kebinguyen', 'Kẻ bị nguyền rủa', 'villager', 'monster', 0, 20, 'cursed', -3, 'Ban đầu thuộc phe Dân; nếu bị Sói hoặc Ma Cà Rồng cắn sẽ lập tức gia nhập phe đó thay vì chết.'],
  ['bigfoot', 'Chân to', 'villager', 'monster', 0, 8, 'passive', -2, 'Tiên tri soi ra Ma sói; tự động hóa thành Ma sói thật khi có một ngày không ai bị treo cổ.'],
  ['nostradamus', 'Nostradamus', 'third', 'monster', 0, 1, 'idol', 1, 'Đêm đầu tiên chọn một người chơi để nhận biết phe của họ và đồng hành thắng thua cùng phe đó.'],
  ['bloodymary', 'Bloody Mary', 'villager', 'monster', 0, 46, 'bloodymary', 1, 'Sau khi bị giết, mỗi đêm hiện hồn chọn loại bỏ một người chơi còn sống.'],
  ['nhanban', 'Nhân bản', 'villager', 'monster', 0, 5, 'idol', -2, 'Đêm đầu tiên chọn một hình mẫu; khi hình mẫu qua đời, Nhân bản kế thừa trọn vẹn vai trò của họ.'],
  ['sayruou', 'Say rượu', 'villager', 'monster', 0, 8, 'passive', 4, 'Hai đêm đầu sống như Dân thường; đến đêm thứ 3 tỉnh rượu và nhận vai trò thực sự từ Quản trò.'],
  ['kedanhbom', 'Kẻ đánh bom', 'villager', 'monster', 0, 8, 'passive', -2, 'Khi bị loại bởi bất kỳ nguyên nhân nào, hai người sống ngồi sát trái và phải cũng nổ tung theo.'],
  ['metre', 'Mẹ trẻ', 'villager', 'monster', 0, 6, 'idol', -1, 'Đêm đầu tiên chọn một người; nếu Mẹ trẻ thiệt mạng, người được chọn cũng chết theo.'],
  ['frankenstein', 'Frankenstein', 'villager', 'monster', 0, 48, 'target1', 2, 'Có thể chọn lấy năng lực đặc biệt từ một người chơi đã thiệt mạng.'],
  ['mummy', 'Xác ướp', 'villager', 'monster', 0, 47, 'target1', 2, 'Mỗi đêm chọn một người: phiếu bầu của người đó vào ngày hôm sau tự động đi theo Xác ướp.'],
  ['dracula', 'Bá tước Dracula', 'third', 'monster', 0, 43, 'charm', -6, 'Mỗi đêm chọn một người làm Vợ; thắng lập tức khi có đủ 3 người Vợ cùng còn sống.'],
  ['chupacabra', 'Chupacabra', 'third', 'monster', 0, 42, 'chupa', 4, 'Mỗi đêm săn một người: tiêu diệt được Ma sói (và tiêu diệt được mọi người nếu đàn Sói đã hết).'],
  ['ongke', 'Ông kẹ', 'wolf', 'monster', 0, 45, 'sk', -6, 'Ra tay giết một người thay đàn Sói nếu trong đêm đó Sói không giết được ai.'],
  ['zombie', 'Xác sống', 'third', 'monster', 0, 43, 'charm', -5, 'Mỗi đêm ăn não một người khiến họ mất quyền bỏ phiếu; thắng khi toàn bộ người sống đều mất não.'],
  ['theblob', 'Chất nhầy', 'third', 'monster', 0, 43, 'charm', -5, 'Mỗi đêm tự động hợp nhất người sống tiếp theo theo chiều tay phải; thắng khi nuốt trọn cả làng.'],
  ['kethoisao', 'Trưởng giáo phái', 'third', 'monster', 0, 43, 'charm', 1, 'Mỗi đêm thu nạp một tín đồ; thắng lập tức khi mọi người sống sót đều thuộc giáo phái.'],
  ['ducon', 'Du côn', 'third', 'monster', 0, 7, 'hoodlum', 0, 'Đêm đầu tiên chọn 2 mục tiêu; thắng ngay khi cả hai thiệt mạng mà Du côn vẫn còn sống.'],
  ['thangngo', 'Chán đời', 'third', 'monster', 0, 8, 'passive', 1, 'Chiến thắng ngay lập tức nếu bị dân làng biểu quyết treo cổ vào ban ngày.'],
  ['macarong', 'Ma cà rồng', 'third', 'monster', 0, 14, 'vampire', -7, 'Miễn nhiễm vết cắn của Sói. Mỗi đêm hút máu một người; nạn nhân gục chết vào chạng vạng hôm sau.'],
];

export const BASE_ROLES: RoleDef[] = RAW_ROLES.map(
  ([id, name, team, category, defaultCount, order, act, score, desc]) => ({
    id,
    name,
    team,
    category,
    defaultCount,
    order,
    act,
    score,
    desc,
    artKey: id,
  }),
);

export const HIDDEN_ROLE: RoleDef = {
  id: 'hidden',
  name: 'Ẩn vai trò',
  team: 'unknown',
  category: 'villager',
  defaultCount: 0,
  order: 99,
  act: 'none',
  score: 0,
  desc: 'Lá bài đang được giữ bí mật.',
  artKey: 'hidden',
};

export const EVENTS_DB: EventCard[] = [
  { id: 'ev_1', kind: 'artifact', name: 'Mề Đay Bảo Vệ', desc: 'Bảo vệ người giữ khỏi bị treo cổ hoặc bị Sói cắn chết. Cuối mỗi đêm phải trao cho người khác chưa từng giữ, nếu không sẽ bị hủy.' },
  { id: 'ev_2', kind: 'artifact', name: 'Khiên Hộ Mệnh', desc: 'Người giữ cổ vật được bất tử khỏi mọi sát thương trong một đêm.' },
  { id: 'ev_3', kind: 'artifact', name: 'Áo Choàng Hoàng Tử', desc: 'Mọi phiếu bầu treo cổ chống lại người giữ cổ vật này vào ban ngày đều vô hiệu.' },
  { id: 'ev_4', kind: 'artifact', name: 'Gương Tiên Tri', desc: 'Đêm nay người giữ cổ vật được thức dậy soi một người như Tiên tri.' },
  { id: 'ev_5', kind: 'artifact', name: 'Mặt Nạ Cấm Khẩu', desc: 'Chọn một người phải giữ im lặng tuyệt đối trong suốt ngày hôm nay.' },
  { id: 'ev_6', kind: 'artifact', name: 'Gậy Phù Thủy Già', desc: 'Đuổi một người ra khỏi làng trong ngày hôm nay (cấm thảo luận và bỏ phiếu).' },
  { id: 'ev_7', kind: 'artifact', name: 'Cung Tên Thợ Săn', desc: 'Nếu người giữ cổ vật thiệt mạng, lập tức được bắn kéo theo một người khác.' },
  { id: 'ev_8', kind: 'artifact', name: 'Thanh Kiếm Vệ Sĩ', desc: 'Người mà chủ cổ vật bỏ phiếu hôm nay sẽ được bảo vệ, không thể bị treo cổ.' },
  { id: 'ev_9', kind: 'artifact', name: 'Cán Cân Công Lý', desc: 'Lá phiếu biểu quyết treo cổ của người giữ cổ vật được tính gấp đôi (x2).' },
  { id: 'ev_10', kind: 'artifact', name: 'Móng Vuốt Ma Sói', desc: 'Người giữ cổ vật này biến thành Ma sói từ đêm tiếp theo.' },
  { id: 'ev_11', kind: 'artifact', name: 'Màn Sương Ma Cà Rồng', desc: 'Người giữ cổ vật gia nhập phe Ma Cà Rồng và cùng thắng thua với Ma Cà Rồng.' },
  { id: 'ev_12', kind: 'event', name: 'Lời Nguyền Nhiễm Khuẩn', desc: 'Đêm tiếp theo, nạn nhân bị Sói cắn sẽ trở thành Ma sói mới thay vì thiệt mạng.' },
  { id: 'ev_13', kind: 'event', name: 'Án Tử Tức Thì', desc: 'Hôm nay người đầu tiên đủ 2 phiếu nghi ngờ sẽ lập tức bị treo cổ, không có biểu quyết cứu.' },
  { id: 'ev_14', kind: 'event', name: 'Hai Giàn Treo Cổ', desc: 'Ngày hôm nay cả làng thực hiện hai lượt biểu quyết treo cổ.' },
  { id: 'ev_15', kind: 'event', name: 'Tiết Lộ Tiên Tri', desc: 'Quản trò chỉ ra người cuối cùng được Tiên tri soi đêm qua (không tiết lộ kết quả).' },
  { id: 'ev_16', kind: 'event', name: 'Loại Bỏ Theo Trình Tự', desc: 'Mọi người giơ tay. Từng người chỉ một người mình tin tưởng để hạ tay; người cuối cùng lên giàn.' },
  { id: 'ev_17', kind: 'event', name: 'Phiên Tòa Câm Lặng', desc: 'Hôm nay cấm nói chuyện, chỉ dùng cử chỉ tay để chỉ định nghi phạm.' },
  { id: 'ev_18', kind: 'event', name: 'Cú Cắn Mất Phép', desc: 'Đêm tiếp theo, nạn nhân của Sói mất hết chức năng đặc biệt thay vì bị giết.' },
];

export const DEFAULT_COMBOS: ComboDef[] = [
  { id: 'bgvn_basic', category: 'popular', name: 'Cơ Bản Tiêu Chuẩn', recPlayers: '6 - 10 người', desc: 'Tiên tri, Bảo vệ, Ma sói và Dân làng — lý tưởng để làm quen nhịp độ điều phối.', roles: { soi: 2, tientri: 1, baove: 1, danlang: 4 } },
  { id: 'bgvn_death', category: 'popular', name: 'Làng Của Cái Chết', recPlayers: '9 người', desc: 'Dân làng chịu áp lực tìm 2 Sói nhanh chóng khi Phù thủy già đuổi 1 người mỗi sáng.', roles: { danlang: 5, tientri: 1, bagia: 1, soi: 2 } },
  { id: 'bgvn_hesitate', category: 'popular', name: 'Làng Của Sự Lưỡng Lự', recPlayers: '10 người', desc: 'Pháp sư sói và Người hóa sói tạo lớp thông tin nhiễu đánh lừa Tiên tri.', roles: { danlang: 5, tientri: 1, nguoilaisoi: 1, thosan: 1, soi: 1, phapsusoi: 1 } },
  { id: 'bgvn_dark', category: 'popular', name: 'Làng Của Sự Đen Tối', recPlayers: '11 người', desc: 'Hai Ma sói nhưng có Sói cô đơn ngầm phá bầy để độc chiếm chiến thắng.', roles: { danlang: 6, tientri: 1, phuthuy: 1, soi: 1, soicodon: 1, phapsusoi: 1 } },
  { id: 'bgvn_typical', category: 'famous', name: 'Làng Sói Điển Hình', recPlayers: '16 người', desc: 'Kịch bản kinh điển Ultimate Werewolf Deluxe kết hợp Phù thủy, Thợ săn, Thị trưởng, Pháp sư sói.', roles: { danlang: 8, tientri: 1, phuthuy: 1, thosan: 1, thitruong: 1, soi: 3, phapsusoi: 1 } },
  { id: 'bgvn_secret', category: 'famous', name: 'Làng Nhỏ — Bí Mật Lớn', recPlayers: '15 người', desc: 'Gồm Cặp đôi Cupid, Sinh đôi, Kẻ bị nguyền, Người phù phép và Trưởng giáo phái.', roles: { danlang: 4, tientri: 1, tientrihaoquang: 1, hoitamdiem: 2, cupid: 1, nguoiphuphep: 1, nguoilaisoi: 1, soi: 2, kebinguyen: 1, kethoisao: 1 } },
  { id: 'bgvn_debate', category: 'famous', name: 'Làng Của Sự Tranh Luận', recPlayers: '20 người', desc: 'Thêm Con ma, Kẻ phá rối, Sói con và Say rượu đẩy cao tốc độ suy luận.', roles: { danlang: 6, tientri: 1, phuthuy: 1, thosan: 1, thitruong: 1, hoitamdiem: 2, honma: 1, kepharoi: 1, soi: 2, soicon: 1, phapsusoi: 1, soicodon: 1, sayruou: 1 } },
  { id: 'bgvn_party', category: 'chaos', name: 'Làng Ăn Chơi Điên Khùng', recPlayers: '21 người', desc: 'Đủ mọi phe phái: Sói, Phản bội, Trưởng giáo phái, Chán đời, Du côn và Kẻ phá rối.', roles: { danlang: 6, tientri: 1, kepharoi: 1, thitruong: 1, tientrihaoquang: 1, baove: 1, bagia: 1, soi: 4, kephanboi: 1, phapsusoi: 1, kethoisao: 1, thangngo: 1, ducon: 1 } },
  { id: 'bgvn_vamp', category: 'chaos', name: 'Làng Của Ma Cà Rồng', recPlayers: '18 - 27 người', desc: 'Đại chiến ba phe: Dân làng đối đầu Ma sói và đàn Ma cà rồng chết trễ lúc chạng vạng.', roles: { danlang: 7, tientri: 1, phuthuy: 1, baove: 1, thosan: 1, honma: 1, nguoicungcoi: 1, thitruong: 1, hoangtu: 1, danngoc: 1, thamtu: 1, macarong: 3, kephanboi: 1, soi: 2, phapsusoi: 1 } },
];

export function getRoleById(id: string, allRoles: RoleDef[] = BASE_ROLES): RoleDef {
  return allRoles.find((r) => r.id === id) ?? BASE_ROLES[0];
}
