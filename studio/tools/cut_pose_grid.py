# Cut a grid of pose pictures (rows = views, columns = poses, one figure per cell) into transparent cut-outs
# with a ground anchor, plus a manifest the loader (src/pose_pictures.js) reads.
# usage: python3 tools/cut_pose_grid.py <grid.png> <out dir> <set name> "pose1,pose2,..." "view1,view2,..." [flawed pose/view,...]
import sys,os,json,cv2,numpy as np
from scipy import ndimage as ndi
img,out,setname=sys.argv[1:4];poses=sys.argv[4].split(',');views=sys.argv[5].split(',')
flawed=set(sys.argv[6].split(',')) if len(sys.argv)>6 else set()
im=cv2.imread(img);hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV)
fg=((hsv[...,1]>45)&(hsv[...,2]>70)).astype(np.uint8);fg[:60]=0;fg[:,:70]=0
def bands(p,thr,gap):
    on=p>thr;res=[];s=None
    for i,v in enumerate(on):
        if v and s is None:s=i
        if not v and s is not None:res.append([s,i-1]);s=None
    if s is not None:res.append([s,len(on)-1])
    m=[]
    for b in res:
        if m and b[0]-m[-1][1]<gap:m[-1][1]=b[1]
        else:m.append(b)
    return m
cols=bands(fg.sum(0),3,25);rows=bands(fg.sum(1),3,25)
assert len(cols)==len(poses) and len(rows)==len(views),(len(cols),len(rows))
pitch=np.median(np.diff([ (c[0]+c[1])/2 for c in cols[:6]]))  # the standing body centre of each cell: standing's centre + k * pitch
cx0=(cols[0][0]+cols[0][1])/2
os.makedirs(out,exist_ok=True)
# background: the page colour, found by flood fill from the cell border
man={'set':setname,'poses':{},'unit':None}
for r,v in enumerate(views):
    y0,y1=rows[r];pad=14
    # ground line of this row = bottom of the standing figure
    sc=cols[0];stand=fg[y0:y1+1,sc[0]:sc[1]+1];sy=np.where(stand.any(1))[0];base=y0+sy[-1];top=y0+sy[0]
    if man['unit'] is None:man['unit']=round((base-top+1)/630.0,4)   # picture pixels per body-box unit (standing figure = 630 tall)
    for c,p in enumerate(poses):
        xa=int(cx0+c*pitch)   # body centre line of this cell
        x0=max(0,cols[c][0]-pad);x1=min(im.shape[1],cols[c][1]+pad);ya=max(0,y0-pad);yb=min(im.shape[0],y1+pad)
        cell=im[ya:yb,x0:x1].copy()
        bg=np.median(np.concatenate([cell[:6].reshape(-1,3),cell[-6:].reshape(-1,3)]),0)
        d=np.abs(cell.astype(np.int32)-bg).sum(-1)
        near=d<42;lab,_=ndi.label(near);edge=set(np.unique(np.concatenate([lab[0],lab[-1],lab[:,0],lab[:,-1]])))-{0}
        bgmask=np.isin(lab,list(edge))
        body=~bgmask;body=ndi.binary_fill_holes(body)
        lab2,n=ndi.label(body);
        if n>1:sizes=ndi.sum(body,lab2,range(1,n+1));body=lab2==(1+int(np.argmax(sizes)))
        a=cv2.GaussianBlur(body.astype(np.float32),(0,0),0.9)
        a=np.clip((a-0.2)/0.6,0,1)
        rgba=np.dstack([cell,(a*255).astype(np.uint8)])
        bys,bxs=np.where(body);bx0,bx1,by0,by1=bxs.min()-3,bxs.max()+3,bys.min()-3,bys.max()+3
        bx0,by0=max(bx0,0),max(by0,0);rgba=rgba[by0:by1+1,bx0:bx1+1]
        fn=f'{p}__{v}.png';cv2.imwrite(os.path.join(out,fn),rgba,[cv2.IMWRITE_PNG_COMPRESSION,9])
        q='flawed' if f'{p}/{v}' in flawed else 'ok'
        man['poses'].setdefault(p,{})[v]={'file':fn,'w':int(rgba.shape[1]),'h':int(rgba.shape[0]),'ax':round(float(xa-x0-bx0),1),'ay':round(float(base-ya-by0),1),'quality':q}
json.dump(man,open(os.path.join(out,'index.json'),'w'),indent=1)
print('unit',man['unit'],'cells',sum(len(x) for x in man['poses'].values()),'size',sum(os.path.getsize(os.path.join(out,f)) for f in os.listdir(out))//1024,'KB')
