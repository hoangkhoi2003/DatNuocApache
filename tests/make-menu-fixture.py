from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
root=Path(__file__).resolve().parents[1]
im=Image.new("RGB",(1200,1680),"white")
d=ImageDraw.Draw(im)
font=lambda n:ImageFont.truetype("C:/Windows/Fonts/arial.ttf",n)
d.text((80,55),"MENU MẪU",(30,30,30),font=font(64))
d.text((80,145),"Dùng để thử quét menu trong Trạm Nước",(80,80,80),font=font(30))
lines=[
("CÀ PHÊ",250,42),
("Cà phê sữa đá    35.000đ",330,38),
("Bạc xỉu    39.000đ",405,38),
("TRÀ SỮA",540,42),
("Trà sữa ô long    M 42k / L 49k",620,38),
("MATCHA",755,42),
("Matcha latte    49.000đ",835,38),
("TRÀ TRÁI CÂY",970,42),
("Trà đào cam sả    45.000đ",1050,38),
("TOPPING",1190,42),
("Trân châu đen    5.000đ",1270,38),
("Pudding trứng    8.000đ",1345,38),
("Kem cheese    10.000đ",1420,38)
]
for text,y,size in lines: d.text((80,y),text,(20,20,20),font=font(size))
im.save(root/"public/menu-mau.png")
output=root/".sites-runtime/ocr-fixtures"
output.mkdir(parents=True,exist_ok=True)
im2=Image.new("RGB",(2000,950),"white")
d2=ImageDraw.Draw(im2)
for text,x,y,size in [
    ("TRÀ SỮA",80,80,54),("TOPPING",1080,80,54),
    ("Ô long",80,230,42),("35000",760,230,42),
    ("Trà sữa 3Q",80,350,42),("42000",760,350,42),
    ("Trà sữa nhài",80,470,42),("39.000đ",760,470,42),
    ("Trân châu đen",1080,230,42),("5k",1790,230,42),
    ("Pudding trứng",1080,350,42),("8k",1790,350,42),
    ("Kem cheese",1080,470,42),("10k",1790,470,42)
]: d2.text((x,y),text,(20,20,20),font=font(size))
im2.save(output/"two-columns.png")
im2.crop((0,0,1000,950)).save(output/"left-column.png")
im2.crop((1000,0,2000,950)).save(output/"right-toppings.png")
print("Wrote sample menu: five drinks, three toppings; and two-column OCR fixtures.")
