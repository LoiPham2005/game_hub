/**
 * Câu hô cho từng số, `CALLS.vi[0]` là số 1. Câu đầu vần với tên số để cả bàn đoán trước khi lật;
 * câu sau gợi nghĩa rồi nối vào "con số …". Bản tiếng Anh theo lối bingo: một câu vần với số.
 */
const VI: readonly (readonly [string, string])[] = [
  ["Cây nêu trước ngõ dựng một cột", "Mở hàng khai lộc"],
  ["Sáng xuân vừa nở nhành mai", "Có đôi có cặp"],
  ["Mùng một theo mẹ sang nhà bà", "Kiềng ba chân vững"],
  ["Trẻ con rủ nhau chơi trò đi trốn", "Bàn vuông đủ góc"],
  ["Mâm ngũ quả bày trước rằm", "Bàn tay xoè đủ"],
  ["Bà ngồi chia kẹo cho cháu", "Xúc xắc mặt lớn"],
  ["Đầu làng con lân đang nhảy", "Cầu vồng đủ sắc"],
  ["Khói bếp chiều cuối năm bay xám", "Con cua đủ cẳng"],
  ["Bánh tét đòn nào gói cũng kín", "Cửu Long đủ nhánh"],
  ["Đầu năm gặp mặt là cười", "Điểm cao nhất lớp"],

  ["Nồi chè còn thơm mùi bột", "Đôi đũa dựng đứng"],
  ["Mẹ luộc nồi sắn nồi khoai", "Trọn năm đủ tháng"],
  ["Ai kiêng mặc kệ, ta cứ hát ca", "Tây sợ ta không"],
  ["Làm ăn phải có đồng vốn", "Mùa hoa hồng đỏ"],
  ["Trăng tròn vành vạnh đêm rằm", "Đi trọn nửa tháng"],
  ["Lì xì đỏ quý như báu", "Trăng tròn đúng tuổi"],
  ["Suối xuân róc rách nước chảy", "Tuổi vừa biết mộng"],
  ["Áo dài xúng xính đi ăn đám", "Đủ tuổi bầu cử"],
  ["Hẹn về ăn Tết là giữ chữ tín", "Sắp tròn hai chục"],
  ["Vạn thọ nở vàng thắm tươi", "Đếm hết tay chân"],

  ["Năm mới cầu cho mọi điều tốt", "Thế kỷ mình đó"],
  ["Thỏ con vểnh cả đôi tai", "Cặp vịt bơi sông"],
  ["Ông Táo cưỡi chép đi xa", "Tháng chạp cúng bếp"],
  ["Nhớ nhau thì viết lá thư", "Trọn ngày trọn tối"],
  ["Chợ hoa đông đến mấy trăm", "Giáng sinh rộn rã"],
  ["Thằng Tí nhà bên mắt lanh láu", "Cuối chạp chợ đông"],
  ["Ông ngoại ôm đàn ra gảy", "Ngày mừng thầy thuốc"],
  ["Heo đất đâu có ăn cám", "Tháng hai ngắn ngủn"],
  ["Lì xì đây, thôi khóc thì nín", "Năm nhuận mới gặp"],
  ["Cả nhà sum họp đông người", "Giao thừa tới đó"],

  ["Thằng út lúc nào cũng về rốt", "Tháng nào dài nhất"],
  ["Nhà ngoại trồng được cây xoài", "Hàm răng đủ chiếc"],
  ["Chị ba ngồi cắm bình hoa", "Soi gương thành cặp"],
  ["Đi đâu mà vội, cứ từ từ", "Ba rồi tới bốn"],
  ["Be be ngoài ngõ, dê tới thăm", "Râu dài áo mới"],
  ["Xôi chưa kịp chín đã ngồi cáu", "Phố phường Hà Nội"],
  ["Cá chép hoá rồng khoe vảy", "Người không hề sốt"],
  ["Trái bưởi, trái mận, trái trám", "Vừa vừa chân dép"],
  ["Dốc cao có anh cho em vịn", "Ngấp nghé bốn chục"],
  ["Nắng lên rồi dậy thôi, đừng lười", "Tuổi vừa chững chạc"],

  ["Nén nhang ông nội vừa đốt", "Bốn chục thêm tí"],
  ["Tà áo em bay thật dài", "Giày ba cỡ lớn"],
  ["Sáng tinh mơ đã gáy con gà", "Đà Nẵng lăn bánh"],
  ["Bánh mứt đầy nhà ăn còn dư", "Sinh đôi sát vách"],
  ["Cơm no rồi xỉa cây tăm", "Hết giờ hiệp một"],
  ["Chơi kéo co ai cũng hăng máu", "Bốn đi với sáu"],
  ["Hạt đậu vùi đất đã nảy", "Thêm ba năm chục"],
  ["Áo mới đừng để bùn bám", "Hai ngày hai tối"],
  ["Khách về chủ tiễn còn bịn rịn", "Bảy lần bảy đó"],
  ["Trên bàn thờ có trái bưởi", "Nửa trăm tròn trịa"],

  ["Nồi kho phải có nước cốt", "Nửa trăm nhích tí"],
  ["Rủ nhau xúm lại đánh bài", "Nguyên bộ mấy lá"],
  ["Bánh kẹo chất đầy giỏ quà", "Năm anh ba chị"],
  ["Lên chùa nghe tiếng nhà sư", "Anh em dân tộc"],
  ["Mùng hai ngủ nướng, cứ nằm", "Hai tay xoè rộng"],
  ["Nghe mùi thịt kho là háu", "Năm đi với sáu"],
  ["Sàng gạo hạt lép thì sảy", "Năm đi với bảy"],
  ["Cầu khỉ lắc lư, ai dám", "Gần chạm sáu chục"],
  ["Thịt kho còn nóng, thôi ráng nhịn", "Đồng hồ sắp nhảy"],
  ["Trời xuân se lạnh ngồi sưởi", "Một giờ mấy phút"],

  ["Trưa nắng đội nón kẻo sốt", "Sáu chục dư tí"],
  ["Anh Hai gánh nước oằn vai", "Sáu đi với hai"],
  ["Rót mời cả xóm chén trà", "Tỉnh thành thuở trước"],
  ["Bà bảo gì cháu cũng ừ", "Ô trên bàn cờ"],
  ["Vườn dâu xanh lá nuôi tằm", "Sáu đi với năm"],
  ["Đón con xa xứ, mắt đau đáu", "Song lộc vô nhà"],
  ["Nghé con đuôi cứ ngoe ngoảy", "Sáu rồi tới bảy"],
  ["Cây mít ngoài vườn vỏ nhám", "Lộc phát đầy nhà"],
  ["Lụa may áo Tết sờ thật mịn", "Lộn đầu vẫn thế"],
  ["Chú Tư ra sông buông lưới", "Xưa nay mấy ai"],

  ["Đêm về cửa ngõ cài chốt", "Bảy chục thêm tí"],
  ["Kẹo dừa dẻo quá, ngồi nhai", "Phép Tôn Ngộ Không"],
  ["Sáng ra một ấm chè pha", "Bảy đi với ba"],
  ["Xóm làng đông đúc dân cư", "Bảy đi với bốn"],
  ["Chả giò nhân thịt mới băm", "Ba góc của trăm"],
  ["Con bé bụ bẫm trông thật kháu", "Bảy đi với sáu"],
  ["Cá lóc trong rổ còn quẫy", "Đôi lưỡi câu treo"],
  ["Rủ nhau đi xem Quốc Tử Giám", "Thất bát kệ nó"],
  ["Chiếc xe mới cóng trông thật xịn", "Thần tài gõ cửa"],
  ["Cô dâu chú rể vừa cưới", "Ông bà thượng thọ"],

  ["Giỏ cua vừa đổ, lo mà hốt", "Chín lần chín đó"],
  ["Mâm trên có mấy anh con trai", "Tám đi với hai"],
  ["Chúc ông khoẻ mãi chưa già", "Tám đi với ba"],
  ["Về quê ăn Tết, về liền chừ", "Đầu số gọi về nước"],
  ["Ruộng mạ non tay mẹ chăm", "Tám đi với năm"],
  ["Bộ phản nhà ngoại đóng gỗ táu", "Phát trước lộc sau"],
  ["Diều bay mắc ngọn tre gãy", "Tám đi với bảy"],
  ["Răng sâu thì phải đi khám", "Phát tài phát lộc"],
  ["Dò cho kỹ nhé, căng mắt nhìn", "Chín chục thiếu một"],
  ["Cây mai được nước ai tưới", "Số to nhất lồng"],
];

const EN: readonly string[] = [
  "Time to have fun",
  "Just me and you",
  "A nice cup of tea",
  "Knock at the door",
  "Bees in the hive",
  "Pick up sticks",
  "Clouds in heaven",
  "Open the gate",
  "Feeling fine",
  "Hens in a pen",

  "Legs that run",
  "A dozen in a stew",
  "Nothing to fear, you'll see",
  "Roses at the door, love's in the scene",
  "Half a month, the moon is keen",
  "Sweet and never mean",
  "Dancing like a queen",
  "All grown up and seen",
  "Last of the teens",
  "Fingers and toes, that's plenty",

  "A blossom in the sun",
  "Two little ducks in the blue",
  "The Kitchen Gods ride, you and me",
  "Round the clock, then once more",
  "Christmas comes alive",
  "Sticky rice and pudding mix",
  "Seven steps from heaven",
  "February's nearly late",
  "A leap year sign",
  "New Year's Eve, nice and flirty",

  "The longest month is done",
  "Every tooth to chew",
  "Two swans under the tree",
  "Slowly now, one step more",
  "A goat in a tie has arrived",
  "Old Hanoi's streets and bricks",
  "Warm as you should be, says Kevin",
  "Slippers in size great",
  "Hold my hand up the incline",
  "Rise and shine, sporty",

  "Lanterns lit, one by one",
  "A bigger pair of shoes",
  "Rooster up in the tree",
  "Twins who live next door",
  "Half-time, look alive",
  "Peanut candy, take your pick",
  "Seeds sprout under heaven",
  "Two whole days to wait",
  "Seven times seven, in line",
  "Half a hundred, nifty",

  "Coconut cream and a bun",
  "A deck of cards, all new",
  "Baskets of gifts for free",
  "Temple bells galore",
  "High fives, high fives",
  "Something smells good, come quick",
  "Shake the rice, clean and even",
  "A monkey bridge, stand up straight",
  "The clock's about to chime",
  "Minutes in an hour, nice and thrifty",

  "Wear a hat in the sun",
  "Water jars, one and two",
  "A pot of jasmine tea",
  "Squares on a chessboard floor",
  "Silkworms in the hive",
  "Double luck, double clicks",
  "Buffalo calves, all eleven",
  "Jackfruit on a plate",
  "Upside down, still fine",
  "Cast the nets, the sea's not empty",

  "Lock the gate, day is done",
  "Monkey King tricks, quite a few",
  "Morning brew for you and me",
  "Neighbours by the score",
  "Three quarters, still alive",
  "A bonny baby, cheeks to kiss",
  "Two fish hooks, one for Devon",
  "Seven, then eight, that's fate",
  "Fortune's at the door, all mine",
  "Grandpa's birthday, hale and hearty",

  "Nine times nine, sums are fun",
  "Boys at the table, quite a crew",
  "Long may Grandma be",
  "Phone home, Vietnam's at the core",
  "Green rice fields thrive",
  "Fortune first, then a lucky mix",
  "A kite in the bamboo, up to heaven",
  "Lucky, lucky, double eight",
  "Look closely, next is ninety",
  "Biggest ball in the cage, mighty",
];

const VI_DIGITS = ["không", "một", "hai", "ba", "bốn", "năm", "sáu", "bảy", "tám", "chín"];
function vietnamese(number: number): string {
  const [tens, ones] = [Math.floor(number / 10), number % 10];
  if (tens === 0) return VI_DIGITS[ones]!;
  const head = tens === 1 ? "mười" : `${VI_DIGITS[tens]} mươi`;
  if (ones === 0) return head;
  if (ones === 5) return `${head} lăm`;
  if (tens > 1 && ones === 1) return `${head} mốt`;
  if (tens > 1 && ones === 4) return `${head} tư`;
  return `${head} ${VI_DIGITS[ones]}`;
}

const EN_SMALL =
  "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(
    " ",
  );
const EN_TENS = "_ _ twenty thirty forty fifty sixty seventy eighty ninety".split(" ");
function english(number: number): string {
  if (number < 20) return EN_SMALL[number]!;
  const ones = number % 10;
  return EN_TENS[Math.floor(number / 10)]! + (ones ? `-${EN_SMALL[ones]}` : "");
}

export type Call = {
  /** Hô trước khi lật số. */
  tease: string;
  /** Hô lúc lật, đứng trước tên số. */
  lead: string;
  words: string;
};

export function callOf(number: number, locale: string): Call {
  if (locale === "vi") {
    const [tease, hint] = VI[number - 1]!;
    return { tease, lead: `${hint}, con số`, words: vietnamese(number) };
  }
  return { tease: EN[number - 1]!, lead: "Number", words: english(number) };
}
