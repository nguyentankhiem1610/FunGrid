# FunGrid

Nền tảng chơi game cùng bạn bè trên trình duyệt: tạo phòng, gửi mã 6 ký tự, vào chơi. Không cần server riêng, dữ liệu real-time chạy qua Firebase Realtime Database.

Trò chơi: Vẽ Đoán Từ, Tiến Lên Miền Nam, Xì Dách, Ma Sói, Poker Texas Hold'em, Mậu Binh.

## Chạy thử trên máy, không cần tài khoản Firebase

Cần Node 22+ và Java 21+ (cho Firebase Emulator). Mở hai cửa sổ dòng lệnh:

```
npm install
npm run emulators
```

```
npm run dev:local
```

Mở http://localhost:5173 trong nhiều tab, mỗi tab là một người chơi khác nhau.

## Kết nối Firebase thật

1. Vào https://console.firebase.google.com, tạo dự án mới (gói Spark miễn phí).
2. **Build > Authentication > Sign-in method**: bật **Anonymous**.
3. **Build > Realtime Database > Create Database**: chọn khu vực Singapore, chế độ **locked mode**.
4. Trong tab **Rules** của Realtime Database, dán toàn bộ nội dung `database.rules.json` rồi bấm **Publish**. Bỏ qua bước này thì không ai vào phòng được.
5. **Project settings > General > Your apps**: thêm ứng dụng Web, lấy các giá trị cấu hình.
6. Sao chép `.env.example` thành `.env`, điền các giá trị vào, chạy `npm run dev`.

## Đưa lên Vercel

1. Đẩy mã nguồn lên GitHub, vào Vercel chọn **Import Project**.
2. Trong **Environment Variables**, thêm đủ các biến `VITE_FIREBASE_*` giống file `.env`.
3. Deploy. `vercel.json` đã cấu hình để link mời `/room/<mã>` mở được trực tiếp.

Bản đang chạy: https://fungrid.vercel.app. Mỗi lần push lên nhánh `main`, Vercel tự deploy bản mới.

## Cách hoạt động

Trình duyệt của Chủ phòng làm trọng tài: người chơi gửi nước đi vào `games/<phòng>/actions`, trọng tài áp dụng luật rồi ghi ra:

- `public`: phần cả bàn cùng thấy
- `private/<uid>`: bài hoặc vai của riêng từng người, quy tắc database chỉ cho đúng người đó đọc
- `secret`: toàn bộ ván, chỉ Chủ phòng hiện tại đọc được, để người kế nhiệm tiếp quản khi chủ rớt mạng

**Giới hạn cần biết:** vì không có server, Chủ phòng rành kỹ thuật có thể mở công cụ lập trình và xem được cả ván. Những người chơi khác thì không. Muốn chặn cả Chủ phòng thì phải chuyển trọng tài sang server hoặc Vercel Function.

Phòng bị bỏ quên không tự xóa ngay; mã phòng cũ hơn 24 giờ được dùng lại.

## Thêm trò chơi mới

1. Tạo `src/games/<ten>/logic.ts` theo kiểu `GameLogic` trong `src/core/types.ts`. Đây là luật thuần, không đụng tới Firebase.
2. Tạo `src/games/<ten>/Board.tsx` để hiển thị.
3. Khai báo trong `src/games/registry.ts`.

## Lệnh

| Lệnh | Việc |
| --- | --- |
| `npm run dev` | Chạy với Firebase thật |
| `npm run dev:local` | Chạy với emulator |
| `npm run build` | Kiểm tra TypeScript và đóng gói |
| `npm test` | Kiểm thử luật chơi |
| `npm run test:rules` | Kiểm thử quy tắc bảo mật (cần emulator đang chạy) |
