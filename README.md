# tramnuocvero

Web đặt nước buổi sáng cho team, giao diện kem và olive. Mã nguồn chạy với React, Vinext và Cloudflare Workers. Dữ liệu dùng D1; ảnh menu lưu R2. Menu/quán ban đầu là **dữ liệu mẫu** để thử, không đại diện cho một quán thật.

## Mở bằng VS Code

Mở thư mục này bằng File → Open Folder, rồi chọn Terminal → New Terminal. Chạy `.\dev.cmd` trong terminal (dùng được cả CMD và PowerShell). Giữ terminal mở, rồi mở địa chỉ localhost được in ra. Nhấn Ctrl+C để dừng web.

Máy hiện tại đã có Node tại C:\\Program Files\\nodejs; file dev.cmd tự thêm đường dẫn Node cho phiên chạy này. File dev.ps1 chỉ dành cho PowerShell; chạy trực tiếp file .ps1 trong CMD có thể mở Notepad thay vì khởi động web.

- `npm run dev`: xem web ở địa chỉ local do terminal in ra.
- `node scripts/test.mjs`: kiểm tra quy tắc tính giá, phân quyền, giờ chốt và tách menu.
- `npx tsc --noEmit`: kiểm tra TypeScript.
- Build/deploy qua Sites theo cấu hình trong .openai/hosting.json.

## Dùng web

1. Chủ web bấm **Đăng nhập quản lý** ở cuối trang (hoặc mở `/admin`), nhập tài khoản và mật khẩu riêng đã cấu hình. Không có đăng ký admin công khai. Đăng nhập ChatGPT không cấp quyền quản lý trong phiên bản này.
2. Thư viện quán → Thêm quán & quét menu. Tải JPG/PNG/WebP (tối đa 8 MB/ảnh, 20 ảnh/quán).
3. Khoanh vùng cần đọc hoặc chọn số cột; khu topping có thể chọn “Chỉ topping”. Quét ảnh, đối chiếu hai bảng Món và Topping riêng. Xác nhận từng dòng bị đánh dấu.
4. Trong bảng topping, chọn danh mục rồi bấm áp dụng; topping của các món trong danh mục đó được thay bằng bảng hiện tại. Sau khi sửa bảng, bấm áp dụng lại. Có thể chỉnh riêng từng món. Topping chưa áp dụng vẫn được lưu riêng.
5. Mở đợt buổi sáng, chọn giờ chốt và giờ nhận theo múi giờ Việt Nam.
6. Đồng nghiệp mở link, nhập tên, chọn món và đặt; không cần tài khoản. Đơn được lưu chung trên D1 và cập nhật mỗi 15 giây.
7. Quản lý → Chốt đợt → Copy đơn gửi quán hoặc bản theo tên. Có xuất CSV, đánh dấu đã thu tiền, tắt món hết, cập nhật đã đặt/đã nhận.
8. Thư viện quán → biểu tượng thùng rác → xác nhận Xóa quán. Quán bị ẩn khỏi thư viện, lịch sử bill được giữ. Quán đang dùng ở đợt chưa hoàn tất không thể xóa; cần hoàn tất đợt hoặc chuyển sang quán khác.

Trang đặt nước cho phép truy cập bằng link. Chỉ chủ web được xem toàn bộ bill và chỉnh menu. Mỗi khách dùng cookie HttpOnly ngẫu nhiên để giữ quyền sửa đơn trên cùng trình duyệt trong 180 ngày; đổi thiết bị, xóa cookie hay chế độ ẩn danh sẽ không tìm lại được đơn cũ. Trùng tên không cấp quyền vào đơn người khác. Người đặt có thể sửa/hủy đơn của mình trước giờ chốt; đơn đã đánh dấu thanh toán cần người quản lý bỏ đánh dấu trước.

## Đọc ảnh menu

OCR chạy trên trình duyệt bằng Tesseract.js 6.0.1, ưu tiên tiếng Việt với bộ tessdata_best 4.1.0. Lần đầu tải thư viện và dữ liệu ngôn ngữ; các lần sau tận dụng cache. Không cần API key. Ảnh gốc chỉ được lưu R2 khi bấm Lưu menu; bản làm rõ ảnh dùng tạm để quét.

Bản này phóng ảnh nhỏ, thêm lề, có tùy chọn tăng tương phản; hỗ trợ khoanh vùng bằng kéo hoặc nhập phần trăm và chia 1–3 cột. Tên và giá được ghép theo tọa độ chữ. Lỗi dính từ được tách theo khoảng trống trên ảnh và đánh dấu để đối chiếu. Bộ tách giá nhận 35000, 35 000, 35.000đ, 35,5k, size M/L; sửa chữ O/I nhầm số chỉ trong cụm giá và luôn yêu cầu kiểm tra lại. Giá khác khi quét lại không tự ghi đè giá đang có.

Topping có bảng riêng: nhận TOPPING/TOPPINGS/ADD-ONS, giá riêng từng dòng hoặc giá chung ghi ở tiêu đề. Các dòng chưa tách được được liệt kê để bổ sung. Tên/giá độ tin cậy thấp, ghép từ hai dòng, giá bất thường hoặc size chưa rõ cần xác nhận từng dòng trước khi lưu.

Ảnh nhiều cột không đều, nghiêng, chữ nghệ thuật, dấu tiếng Việt hoặc nền phức tạp vẫn có thể sai. Nên khoanh từng cột hoặc riêng khu topping và đối chiếu toàn bộ kết quả. Kiểm thử ảnh mẫu không bảo đảm chính xác với mọi menu quán.

Kiểm tra: scripts/test.mjs chạy quy tắc parser, bố cục, lưu topping, tính bill và phân quyền. tests/ocr-smoke.cjs chạy OCR thật trên ảnh mẫu, hai cột và vùng topping (cần Pillow để tạo fixture và các package kiểm thử ghi ở đầu file). Những kiểm tra này không thay thế kiểm tra giao diện trực tiếp trên trình duyệt.

Tài liệu: [Tesseract.js API](https://github.com/naptha/tesseract.js/blob/v6.0.1/docs/api.md), [bộ tiếng Việt](https://github.com/tesseract-ocr/tessdata_best/tree/4.1.0), [xử lý chất lượng ảnh](https://tesseract-ocr.github.io/tessdoc/ImproveQuality.html).

## Dữ liệu và giới hạn

- Quyền quản lý được kiểm tra ở server bằng phiên đăng nhập lưu D1. Cookie HttpOnly/SameSite=Strict/Secure (HTTPS) chứa mã ngẫu nhiên 256 bit; database chỉ lưu mã băm. Phiên hết hạn sau 12 giờ và bị thu hồi khi đăng xuất. Đổi cấu hình tài khoản/mật khẩu cũng vô hiệu hóa phiên cũ. API chỉ trả toàn bộ bill cho admin.
- Mật khẩu được băm PBKDF2-SHA256 100.000 vòng với salt ngẫu nhiên và HMAC pepper riêng ở máy chủ. Có giới hạn đăng nhập 5 lần/IP và 30 lần toàn cục mỗi 15 phút; đăng nhập đúng xóa bộ đếm IP. Tham khảo Web Crypto của Cloudflare: https://developers.cloudflare.com/workers/runtime-apis/web-crypto/
- Máy chủ tính lại giá/topping và khóa đơn theo giờ chốt, không tin giá gửi từ trình duyệt.
- Cập nhật có kiểm tra revision, thử lại khi nhiều người gửi cùng lúc. ID đơn chống gửi trùng khi thử lại.
- Lịch sử đơn lưu tên món, tùy chọn và đơn giá tại thời điểm đặt.
- Giỏ nháp và tên gợi nhớ lưu riêng trên thiết bị; đơn chính thức, quán và ảnh không dùng localStorage.
- Bản đầu giới hạn 50 quán, 300 món/quán, 300 đợt, 5.000 đơn; chưa tự thu tiền hay gửi tin nhắn quán.
- Topping và lựa chọn đường/đá cần người quản lý đối chiếu với khả năng thực tế của quán.

## Kiểm tra local database

Migration đã tạo ở drizzle/. Build tạo dist/server/wrangler.json. Chỉ khi database local chưa được khởi tạo mới chạy migration theo README của starter; không chạy lại SQL CREATE TABLE đã áp dụng.

Cấu hình tài khoản riêng bằng ADMIN_USERNAME, ADMIN_PASSWORD_HASH, ADMIN_AUTH_PEPPER. Bản online lưu trong Sites runtime secrets; local lưu trong .dev.vars (được Git bỏ qua), thêm LOCAL_DEV_AUTH="true" để dùng cookie trên localhost HTTP. Không lưu mật khẩu gốc vào source hoặc README. Sau khi đổi .dev.vars, khởi động lại dev.cmd. Không đặt LOCAL_DEV_AUTH ở bản online.

Migration mới: 0001_silky_thunderbolt_ross.sql thêm bảng phiên đăng nhập và giới hạn thử mật khẩu. Chỉ chạy migration chưa áp dụng vào database local.

Ảnh banner và prompt được ghi trong ASSETS.md.

## Nhập menu TXT và ảnh quán

Trong **Thư viện quán → Thêm quán & nhập menu** (hoặc biểu tượng bút ở quán), **Nhập TXT** là lựa chọn mặc định. Tải mẫu, mở trong Notepad/VS Code, lưu UTF-8 rồi chọn/thả file .txt. Có thể dán nội dung và bấm nhập.

```text
TRAM-NUOC/1
QUAN: Tên quán
MO_TA: Giới thiệu tùy chọn

[Trà sữa]
Trà sữa ô long | L=28000; XL=36000 | Đã bao gồm topping

[TOPPING]
Pudding | 6000
```

- Mỗi danh mục có dạng [Tên danh mục], tự do đặt tên. Mỗi dòng là một món. Tên size và giá ghép bằng =, các size cách nhau bằng ;. Phần thứ ba sau | là mô tả tùy chọn. Không dùng | trong tên/mô tả.
- Giá ghi đầy đủ bằng đồng, ví dụ 28000; không đoán giá viết tắt, không tự sửa chữ thành số. Giá từ 1000–2000000, hoặc 0 nếu miễn phí.
- [TOPPING] chứa tên và một giá mỗi dòng. Topping đã có sẵn trong giá đồ uống ghi ở mô tả; topping mua thêm được giữ trong bảng riêng. Chọn danh mục và bấm áp dụng để cho phép khách mua thêm. Sau khi cập nhật giá topping bằng TXT, áp dụng lại để cập nhật giá trên từng món.
- File lỗi sẽ báo số dòng, không nhập một phần. Giới hạn 256 KB, 300 món, 20 topping. Dòng bắt đầu bằng # là ghi chú.
- Nhập lại: cập nhật giá/mô tả món trùng tên trong cùng danh mục, giữ mã món, trạng thái hết món và topping đã áp dụng. Món không có trong file vẫn được giữ; xóa thủ công nếu cần. Khi sửa quán, tên QUAN phải khớp tên quán hiện tại.
- File chỉ điền bảng nháp. Kiểm tra rồi xác nhận và bấm **Lưu menu vào thư viện** để lưu.
- [Mẫu trống](public/menu-template.txt) và [menu 1995](public/menu-1995.txt) được tải trực tiếp trong giao diện. Menu 1995 chép từ ảnh người dùng: 88 món, 7 danh mục, 17 topping. Các vị chung dòng được tách riêng. Bánh plan sữa cafe được quy đổi 3 cái × 7000 = 21000đ/phần vì ảnh yêu cầu tối thiểu 3 cái. Đối chiếu giá và topping hiện có với quán trước khi mở đợt.
- **Ảnh đại diện quán** nhận JPG/PNG/WebP tối đa 8 MB. Tải ảnh không gian, mặt tiền hoặc logo, xem trước, đổi/bỏ ảnh rồi lưu. Ảnh được lưu R2, hiện trong thư viện, cửa sổ xem quán và đầu menu đang đặt; ảnh menu gốc vẫn là bộ riêng.
- Chuyển trang, mở hộp thoại, thẻ món/quán và ảnh có chuyển động nhẹ. Tôn trọng tùy chọn giảm chuyển động của hệ điều hành.

## Bộ ảnh menu, copy đơn và xuất PNG

Tên trang trên tab trình duyệt là **tramnuocvero**. Logo và bill của team mang tên **trạm nước Vê Rờ**. Ảnh gửi quán mang tên **APACHE 2**.

- Bấm **Ảnh menu** ở trang đặt nước, hoặc biểu tượng ảnh trên thẻ quán. Có ảnh trước/sau, ảnh nhỏ để chọn trang, phóng to và mở ảnh gốc. Admin bấm **Thêm nhiều ảnh**, chọn nhiều file, rồi **Lưu bộ ảnh**; có thể bỏ ảnh trước khi lưu. Giới hạn 20 ảnh/quán, JPG/PNG/WebP, 8 MB/ảnh. Cập nhật bộ ảnh không sửa menu món, ảnh đại diện hoặc bill. Server chặn khách chỉnh ảnh và phát hiện bộ ảnh đã thay đổi khi đang sửa.
- **Copy đơn gửi quán** và **Theo tên** bỏ các lựa chọn đường/đá “Bình thường”. Ví dụ: `2 × Trà đào · L · Ít đá`. Size, yêu cầu đặc biệt, topping và ghi chú vẫn giữ. Món khác giá hoặc tùy chọn không bị gộp nhầm.
- **Quản lý → Sẵn sàng gửi quán → Xuất ảnh**: chọn gom món hoặc theo tên, xem trước rồi tải PNG. Ảnh có thương hiệu, quán, đợt, giờ nhận theo giờ Việt Nam, số ly, tổng tiền và tiền từng dòng. Tiền tính từ đơn đã đặt; không lấy giá menu mới.
- Đơn dài tự chia trang; tải từng trang bằng nút rõ số trang. Tạo từng ảnh theo trang để tránh tạo một canvas quá lớn. Nội dung là bản chụp dữ liệu lúc mở hộp thoại; đóng/mở lại để lấy đơn mới nhất. Việc tải ảnh không tự gửi tin nhắn.

Kiểm thử ảnh: tests/order-image-smoke.cjs dùng @napi-rs/canvas ở .sites-runtime/ocr-check/node_modules và font hệ thống Windows để tạo PNG mẫu, kiểm tra ảnh dài. Không cần các package kiểm thử này khi chạy web.


## Chốt bill, chia khuyến mãi và thanh toán QR

1. Quản lý → chọn đợt → **Chốt đợt này**. Trong **Chốt bill · Chia tiền**, nhập **Tổng bill cuối cùng** bằng đồng (ví dụ 270000). Hệ thống chia phần giảm đều theo người nhận. Nếu tổng lớn hơn tiền món, phần chênh lệch được chia thành phụ phí.
2. Cùng tên (không phân biệt hoa/thường, giữ dấu tiếng Việt) trên cùng trình duyệt/cookie được tính một người, dù đặt nhiều đơn. Trùng tên ở thiết bị khác không bị gộp. Phần giảm không vượt tiền món của một người; phần dư được chia tiếp. Tiền nguyên đồng, tổng các bill luôn khớp số cuối cùng.
3. Tải ảnh QR nhận tiền ngân hàng JPG/PNG/WebP tối đa 8 MB. Có thể thêm ngân hàng, số tài khoản, tên chủ tài khoản và lời nhắn. **Lưu bill** giữ nháp; **Mở thanh toán** lưu và mở trong cùng một lần cập nhật.
4. Mọi người vào **Đơn của tui → Thanh toán nước** để xem tiền món, phần giảm/phụ phí và số cần chuyển. Có tải QR, copy số tiền, số tài khoản, nội dung chuyển theo người. QR dùng chung nên người chuyển cần nhập đúng số tiền/nội dung hiển thị.
5. Sau khi chuyển, khách bấm **Tui đã chuyển**. Trạng thái chuyển thành **Chờ xác nhận**. Quản lý kiểm tra ngân hàng rồi đánh dấu **Đã nhận tiền**; hệ thống không kết nối ngân hàng và không tự xác thực giao dịch.
6. **Tạm đóng thanh toán** ẩn QR và chặn báo chuyển mới. Có thể sửa thông tin ngân hàng rồi mở lại; số tiền đã mở được cố định để đối soát, các báo chuyển và xác nhận được giữ. Bill 0đ hiển thị không cần chuyển.
7. **Copy bill thanh toán** có số tiền sau giảm của từng người. Các bản copy/PNG/CSV ở **Sẵn sàng gửi quán** giữ giá món gốc để đối chiếu đơn quán.

QR được lưu riêng trong R2; API ảnh kiểm tra quyền mỗi lần và không cache. Khách chỉ đọc QR khi có đơn trong đợt đang mở thanh toán và chỉ thấy bill của mình. Cấu hình nháp và bill cả team chỉ trả cho admin. Các thao tác kiểm tra phiên bản bill để chặn cập nhật từ màn hình cũ. Đơn cũ đã đánh dấu thu theo giá gốc cần đối chiếu và bỏ dấu trước khi áp dụng cách chia mới.

Kiểm thử bổ sung: tests/payments.cjs kiểm tra phân bổ, tiền dư, bill 0đ, nhiều đơn/người, trùng tên, quyền quản lý/khách, ảnh QR trước/sau mở, báo chuyển và đối soát.


## Đợt có người mời nước

Trong **Quản lý**, chọn đợt → **Có người mời nước** → nhập tên người mời và lời nhắn tùy chọn → **Xác nhận mời & đóng thanh toán**.

- Có thể bật trước khi team đặt món hoặc sau khi đã mở thanh toán. Đợt đặt món vẫn giữ nguyên giờ chốt; tất cả đơn trong đợt, gồm đơn đặt sau đó, đều được mời.
- Trang chính thông báo tên người mời. Đơn cá nhân hiển thị **Được mời · 0đ**, ẩn QR và nút báo chuyển. Chế độ này chỉ áp dụng cho đợt đã chọn.
- Không sửa giá món, tổng tiền quán đã lưu hay các cờ đã nhận tiền/báo chuyển trước đó. Quản lý và người đặt vẫn thấy thông tin chuyển trước đó để đối chiếu; việc hoàn tiền nếu cần được xử lý riêng ngoài web.
- **Sửa lời mời** để đổi tên/lời nhắn. **Bỏ chế độ mời** đưa về chia bill nhưng thanh toán vẫn đóng; quản lý cần mở lại riêng. Thay đổi chế độ có kiểm tra phiên bản, chặn yêu cầu thanh toán từ màn hình cũ.
- **Copy thông báo & bill** ghi tên người mời và số cần chuyển 0đ. Danh sách gửi quán vẫn giữ tiền món gốc.

Kiểm thử chế độ mời nằm trong tests/payments.cjs, bao gồm phân quyền, ẩn QR, đơn đặt sau lời mời, giữ lịch sử chuyển tiền, phục hồi chia bill và chống cập nhật cũ.
