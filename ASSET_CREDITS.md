# Ảnh màn chào trạm nước Vê Rờ

## Bộ ảnh Noel tone sáng hiện tại

Ba ảnh chụp studio minh họa cho giao diện trang chủ Noel nền sáng, lưu cục bộ trong `public/` (mang tính minh họa giao diện, không phải ảnh sản phẩm quán thật):

- `public/noel-light-juice.jpg` — Nước trái cây mùa Noel (cam đỏ, nam việt quất, cành thông phủ tuyết, quả châu vàng trên nền tuyết ngà sáng).
- `public/noel-light-boba.jpg` — Trà sữa trân châu đường nâu (ống hút vàng đồng, cam sấy, cành thông phủ tuyết, ruy băng champagne trên nền kem sáng).
- `public/noel-light-coffee.jpg` — Cà phê sữa đá (cốc pha lê cắt giác, thanh quế, hoa hồi, cành thông tầm gửi đỏ trên nền đá sáng).

## Nhạc Noel trang chủ (CC BY 4.0)

Các bản nhạc nền mùa Giáng Sinh trong `public/` được phát hành theo giấy phép [Creative Commons: By Attribution 4.0](https://creativecommons.org/licenses/by/4.0/) của Kevin MacLeod (`incompetech.com`):

- `public/noel-jingle-bells.mp3` — *"Jingle Bells"* — Kevin MacLeod (incompetech.com)
- `public/noel-deck-the-halls.mp3` — *"Deck the Halls B"* — Kevin MacLeod (incompetech.com)
- `public/noel-jingle-calm.mp3` — *"Jingle Bells (Calm)"* — Kevin MacLeod (incompetech.com)

## Ảnh gốc trước đây (lưu trữ)

Đây là ảnh chụp minh họa cho màn chào trước đây, không đại diện món hoặc quán đang mở đơn. Ảnh được lưu trong `public/` để website không phụ thuộc việc tải ảnh từ bên thứ ba.

| Tệp | Tác giả | Ảnh gốc |
| --- | --- | --- |
| `public/welcome-matcha.jpg` | Cody Chan | [A glass of refreshing matcha iced latte](https://unsplash.com/photos/a-glass-of-refreshing-matcha-iced-latte-Oog-4Ox0rv8) |
| `public/welcome-coffee.jpg` | Ichsan Chairul | [Iced coffee with milk and ice in a glass](https://unsplash.com/photos/iced-coffee-with-milk-and-ice-in-a-glass-_gDPQLeHC-A) |
| `public/welcome-boba.jpg` | Najib Chari | [A creamy beverage with caramel swirls and tapioca pearls](https://unsplash.com/photos/a-creamy-beverage-with-caramel-swirls-and-tapioca-pearls-AL3uWJvhfWE) |

Mỗi trang ảnh gốc ghi nhận ảnh được sử dụng theo [Unsplash License](https://unsplash.com/license). Truy xuất ngày 25/10/2026. Giữ ảnh gốc; việc căn khung và chuyển động được thực hiện trong CSS.

## Transparent fallback

- Final asset: `public/welcome-matcha-cutout.webp`.
- Built-in Imagegen edit, with a transparent alpha background, based on the Cody Chan photograph above. Optimized to WebP for the web.
- Used as the loading / WebGL-unavailable fallback. The interactive glasses themselves are procedural 3D geometry, materials, and lighting in `app/drink-scene.ts`; their cylindrical side and top surfaces sample the three credited photographs. They are not photogrammetry scans.

Final prompt:

> Use case: background-extraction. Asset type: transparent product cutout for a premium interactive beverage website. Edit target: the provided photograph of one iced matcha latte in a clear glass. Remove the entire café, tabletop, shadows on the table, and background. Keep ONLY the complete original glass, drink, foam and ice. Preserve the photographed shape, colors, ice arrangement, real condensation, glass rim and detailed reflections. Refine background-contaminated transparent glass edges naturally. Center the full upright glass in a portrait canvas with 8% clear margin around all edges; do not crop the glass. Genuine transparent alpha background, no scene, no ground plane, no backdrop, no shadow outside the glass, no text, no border, no added objects. Photographic quality, not illustration.
