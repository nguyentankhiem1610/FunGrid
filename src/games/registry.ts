import { lazy } from 'react'
import { Brush, Club, Diamond, Moon, Rows3, Spade } from 'lucide-react'
import type { GameDef } from '../core/types'
import { logic as skribbl } from './skribbl/logic'
import { logic as tienlen } from './tienlen/logic'
import { logic as xidach } from './xidach/logic'
import { logic as werewolf } from './werewolf/logic'
import { logic as poker } from './poker/logic'
import { logic as maubinh } from './maubinh/logic'

const seconds = (...values: number[]) => values.map((value) => ({ value, label: `${value} giây` }))

/**
 * Thêm trò mới: tạo src/games/<ten>/logic.ts (luật thuần) và Board.tsx (giao diện), rồi khai báo ở đây.
 */
export const GAMES: GameDef[] = [
  {
    id: 'skribbl', name: 'Vẽ Đoán Từ', tagline: 'Vẽ xấu càng vui', minPlayers: 2, maxPlayers: 12, color: 'var(--color-sen)', icon: Brush,
    logic: skribbl, Board: lazy(() => import('./skribbl/Board')),
    settings: [
      { key: 'rounds', label: 'Số vòng', options: [1, 2, 3, 5].map((value) => ({ value, label: `${value} vòng` })), default: 3 },
      { key: 'drawTime', label: 'Thời gian vẽ', options: seconds(60, 80, 120), default: 80 },
    ],
    rules: [
      'Mỗi lượt một người chọn 1 trong 3 từ để vẽ, những người khác gõ đáp án vào khung chat.',
      'Không cần gõ dấu hay viết hoa. Đoán càng nhanh điểm càng cao, người đầu tiên được thêm 50 điểm.',
      'Nửa thời gian trôi qua sẽ mở một chữ cái gợi ý, sau đó thêm một chữ nữa.',
      'Người vẽ được tối đa 250 điểm tùy số người đoán đúng.',
      'Người đã đoán đúng chỉ trò chuyện được với người vẽ và những người cũng đã đoán đúng.',
    ],
  },
  {
    id: 'tienlen', name: 'Tiến Lên Miền Nam', tagline: 'Giữ heo hay chặt heo?', minPlayers: 2, maxPlayers: 4, color: 'var(--color-mai)', icon: Spade,
    logic: tienlen, Board: lazy(() => import('./tienlen/Board')),
    settings: [{ key: 'turnTime', label: 'Thời gian mỗi lượt', options: seconds(15, 25, 40), default: 25 }],
    rules: [
      'Thứ tự: 3 nhỏ nhất, 2 (heo) lớn nhất. Chất: bích, chuồn, rô, cơ. Ván đầu người giữ lá nhỏ nhất đi trước và phải đánh lá đó.',
      'Đánh lẻ, đôi, sám, sảnh từ 3 lá, đôi thông từ 3 đôi, tứ quý. Heo không nằm trong sảnh.',
      '3 đôi thông chặt 1 heo. Tứ quý chặt 1 heo, đôi heo và 3 đôi thông. 4 đôi thông chặt tất cả các loại trên và không cần đợi lượt.',
      'Chặt heo đen 1 điểm, heo đỏ 2, 3 đôi thông 3, tứ quý 4. Chặt chồng cộng dồn cho người bị chặt cuối cùng.',
      'Bỏ lượt thì chờ hết vòng. Người về bét còn heo bị phạt thối heo.',
      'Tới trắng: tứ quý heo, sảnh rồng 3 đến A, 5 đôi thông, 6 đôi. Mỗi nhà trả 6 điểm.',
      'Điểm về đích 4 người: +3, +1, -1, -3.',
    ],
  },
  {
    id: 'xidach', name: 'Xì Dách', tagline: 'Rút nữa hay dằn?', minPlayers: 2, maxPlayers: 8, color: 'var(--color-chili)', icon: Diamond,
    logic: xidach, Board: lazy(() => import('./xidach/Board')), settings: [],
    rules: [
      'Mỗi người 2 lá, rút tối đa 5 lá, gần 21 điểm nhất thì thắng. J, Q, K tính 10.',
      'Át tính 1, 10 hoặc 11 khi có tối đa 3 lá; từ 4 lá trở lên tính 1.',
      'Xì bàng (2 át) ăn 3 lần, xì dách (át và lá 10) và ngũ linh (5 lá không quá 21) ăn 2 lần.',
      'Nhà con cần 16 điểm mới được dằn, nhà cái cần 15 điểm mới được xét bài.',
      'Mỗi lượt có 30 giây. Dù quắc hay đủ 5 lá, lượt chỉ hết khi bấm Kết thúc lượt hoặc hết giờ, nên không ai biết bạn có quắc hay không cho tới khi xét bài.',
      'Nhà cái muốn xét ai trước cũng được, rút thêm rồi xét tiếp. Cả hai cùng quắc thì hòa.',
      'Nhà cái giữ nguyên qua các ván. Nhà cái hoặc chủ phòng bấm Chuyển cái để trao cho người khác. Chip chỉ để tính điểm vui, có thể âm.',
    ],
  },
  {
    id: 'werewolf', name: 'Ma Sói', tagline: 'Đừng tin đứa ngồi cạnh', minPlayers: 4, maxPlayers: 15, color: 'var(--color-khe)', icon: Moon,
    logic: werewolf, Board: lazy(() => import('./werewolf/Board')),
    settings: [{ key: 'talkTime', label: 'Thời gian thảo luận', options: seconds(60, 90, 150, 240), default: 90 }],
    rules: [
      'Ban đêm Sói cắn người, Tiên Tri soi, Bảo Vệ che chở, Phù Thủy cứu hoặc đầu độc. Ban ngày cả làng thảo luận và bỏ phiếu treo cổ.',
      'Dân thắng khi hết Sói. Sói thắng khi số Sói bằng hoặc hơn số người còn lại.',
      'Bảo Vệ có từ 5 người, Phù Thủy từ 6 người, Thợ Săn từ 8 người. Số Sói: 1 (đến 6 người), 2 (đến 9), 3 (đến 12), 4.',
      'Phiếu hòa thì không ai bị treo cổ. Người chết lộ vai và chỉ chat được với nhau.',
      'Bầy Sói có khung chat riêng ban đêm. Hòa phiếu cắn thì chọn ngẫu nhiên.',
    ],
  },
  {
    id: 'poker', name: "Poker Texas Hold'em", tagline: 'Mặt lạnh, tay run', minPlayers: 2, maxPlayers: 15, color: 'var(--color-jade)', icon: Club,
    logic: poker, Board: lazy(() => import('./poker/Board')),
    settings: [
      { key: 'chips', label: 'Chip ban đầu', options: [500, 1000, 2000, 5000].map((value) => ({ value, label: String(value) })), default: 1000 },
      { key: 'blind', label: 'Big blind', options: [10, 20, 50, 100].map((value) => ({ value, label: String(value) })), default: 20 },
    ],
    rules: [
      'Mỗi người 2 lá tẩy, 5 lá chung lật dần qua Flop, Turn, River. Ghép 5 lá mạnh nhất trong 7 lá.',
      'Bốn vòng cược: Fold (bỏ bài), Check (xem), Call (theo), Bet hoặc Raise (cược, tố thêm). Mức raise tối thiểu bằng lần raise trước.',
      'All in khi thiếu chip vẫn được tranh phần pot tương ứng, phần dư vào side pot.',
      'Hết giờ: tự Check nếu không phải Call, ngược lại là Fold.',
      'Chip là chip ảo. Hết chip có thể nhận lại để chơi tiếp.',
    ],
  },
  {
    id: 'maubinh', name: 'Mậu Binh', tagline: 'Coi chừng binh lủng', minPlayers: 2, maxPlayers: 4, color: 'var(--color-sky)', icon: Rows3,
    logic: maubinh, Board: lazy(() => import('./maubinh/Board')),
    settings: [{ key: 'time', label: 'Thời gian xếp bài', options: seconds(60, 90, 120), default: 90 }],
    rules: [
      'Xếp 13 lá thành chi đầu 3 lá, chi giữa 5 lá, chi cuối 5 lá. Chi sau phải mạnh hơn hoặc bằng chi trước, nếu không là binh lủng.',
      'So từng chi với từng người, thắng mỗi chi 1 điểm. Thắng cả ba chi nhân đôi. Binh lủng thua cả ba chi nhân đôi.',
      'Thưởng: sám chi đầu 3; cù lũ chi giữa 2; tứ quý chi giữa 8, chi cuối 4; thùng phá sảnh chi giữa 10, chi cuối 5.',
      'Tới trắng: sảnh rồng 13 (đồng hoa 26), lục phé bôn, năm đôi một sám, ba thùng, ba sảnh 6 điểm.',
      'Sảnh A-2-3-4-5 là sảnh nhỏ nhất. Hết giờ máy tự xếp giúp.',
    ],
  },
]

export type GameId = 'skribbl' | 'tienlen' | 'xidach' | 'werewolf' | 'poker' | 'maubinh'
export const getGame = (id: string) => GAMES.find((g) => g.id === id)
