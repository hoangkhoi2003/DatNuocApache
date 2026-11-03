# Ảnh màn chào trạm nước Vê Rờ

Đây là ảnh chụp minh họa cho màn chào, không đại diện món hoặc quán đang mở đơn. Ảnh được lưu trong `public/` để website không phụ thuộc việc tải ảnh từ bên thứ ba.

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
