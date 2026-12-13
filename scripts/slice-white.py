from PIL import Image
import numpy as np, os
SRC='assets-src/media-generation-sheru-outfits-white-0-4063e94f-f2d2-41ab-9cb8-ec22987407dd.webp'
im=Image.open(SRC).convert('RGB'); W,H=im.size
cw,ch=W//5,H//2
for idx in range(10):
    col,row=idx%5,idx//5
    cell=np.asarray(im.crop((col*cw,row*ch,(col+1)*cw,(row+1)*ch))).astype(np.int16)
    r,g,b=cell[:,:,0],cell[:,:,1],cell[:,:,2]
    dom=g-np.maximum(r,b)  # green dominance
    alpha=np.clip((90-dom)/70.0,0,1)  # dom>=90 transparent, <=20 opaque
    alpha=np.where((g>150)&(dom>60),0,alpha)
    out=np.dstack([cell.astype(np.uint8),(alpha*255).astype(np.uint8)])
    # despill semi-transparent edge pixels
    edge=(alpha>0)&(alpha<1)
    out[:,:,1]=np.where(edge,np.minimum(out[:,:,1],np.maximum(r,b)+15),out[:,:,1]).astype(np.uint8)
    img=Image.fromarray(out,'RGBA')
    bbox=img.getchannel('A').point(lambda a:255 if a>12 else 0).getbbox()
    img=img.crop(bbox)
    # pad 6px, resize to height 483
    pad=Image.new('RGBA',(img.width+12,img.height+12),(0,0,0,0)); pad.paste(img,(6,6)); img=pad
    img=img.resize((round(img.width*483/img.height),483),Image.LANCZOS)
    img.save(f'www/assets/sheru-{idx+1}.webp',quality=88,method=6)
    print(idx+1,img.size,os.path.getsize(f'www/assets/sheru-{idx+1}.webp'))
