"""Compose the optional Blender geometry review into a compact JPEG."""
import sys
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont
p=Path(sys.argv[1]);out=Path(sys.argv[2])
sheet=Image.new('RGB',(1500,844),'#111b22');draw=ImageDraw.Draw(sheet)
try:
    big=ImageFont.truetype('DejaVuSans.ttf',26);small=ImageFont.truetype('DejaVuSans.ttf',18)
except OSError:
    big=ImageFont.load_default(size=26);small=ImageFont.load_default(size=18)
for i,(name,label) in enumerate([('recon','Recon courier'),('patrol','Twin-drive patrol'),('picket','Sensor picket'),('relay','Communications relay'),('freight','Modular freighter')]):
    image=Image.open(p/(name+'.png')).convert('RGB');image.thumbnail((482,361));x=(i%3)*500+9;y=(i//3)*420+7
    sheet.paste(image,(x,y));draw.text((x+16,y+369),label,font=big,fill='#d9e3e5')
draw.text((1015,460),'SILENT VECTOR',font=big,fill='#dfb17e')
draw.text((1015,500),'Original procedural model review',font=small,fill='#a3b7bc')
draw.text((1015,531),'Offline geometry render',font=small,fill='#a3b7bc')
out.parent.mkdir(exist_ok=True,parents=True);sheet.save(out,quality=90,optimize=True)
