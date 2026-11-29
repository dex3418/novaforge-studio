# Step 2 of posing a character from its own art: turn the painted ownership maps into a clip region per part and view.
# usage: python3 tools/char_cut.py <dir from char_cut.js>      -> <dir>/parts.json
import sys,json,os,numpy as np,cv2
from scipy import ndimage as ndi
D=sys.argv[1].rstrip('/')+'/';meta=json.load(open(D+'meta.json'));names=meta['names']
def poly(mask,eps=0.9):
    cs,_=cv2.findContours(mask.astype(np.uint8),cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE);d=[]
    for c in cs:
        if cv2.contourArea(c)<6: continue
        a=cv2.approxPolyDP(c,eps,True)[:,0,:]
        if len(a)>=3: d.append('M'+' L'.join('%d %d'%(x,y) for x,y in a)+'Z')
    return ' '.join(d)
CHAIN={}
for sd in 'lr':
    CHAIN['upper_arm_'+sd]=['forearm_'+sd];CHAIN['forearm_'+sd]=['upper_arm_'+sd,'hand_'+sd];CHAIN['hand_'+sd]=['forearm_'+sd]
    CHAIN['thigh_'+sd]=['calf_'+sd];CHAIN['calf_'+sd]=['thigh_'+sd,'foot_'+sd];CHAIN['foot_'+sd]=['calf_'+sd]
out={'fit':meta['fit'],'M':meta['M'],'names':names,'views':{}}
for v,vm in meta['views'].items():
    lab=cv2.imread(D+f'label_{v}.png',0).astype(np.int32);mask=cv2.imread(D+f'mask_{v}.png',0)>127
    shp=cv2.imread(D+f'shape_{v}.png');art=cv2.imread(D+f'art_{v}.png',cv2.IMREAD_UNCHANGED)
    lab=lab*mask
    # label edges are anti-aliased (head|background blends into ids of other parts): keep only solid regions of each id
    K=cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(5,5));clean=np.zeros_like(lab)
    for k in range(1,len(names)+1):
        clean[cv2.morphologyEx((lab==k).astype(np.uint8),cv2.MORPH_OPEN,K)>0]=k
    lab=clean
    ear=[names.index(n)+1 for n in names if n.startswith('ear_')]
    base=np.where(np.isin(lab,ear),0,lab)                    # ears never grab hair: only what a shape covers
    _,(iy,ix)=ndi.distance_transform_edt(base==0,return_indices=True)
    own=np.where(base>0,base,base[iy,ix])*mask
    own=np.where(np.isin(lab,ear),lab,own)                 # pixels no shape covers belong to the nearest part (hair, skirts, sleeves)
    parts={}
    for k,n in enumerate(names,1):
        m=own==k;area=int(m.sum())
        if area<25: parts[n]={'area':area};continue
        clip=(cv2.dilate(m.astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(9,9)))>0)&mask
        # limb pieces overlap their chain neighbours (upper arm-forearm-hand, thigh-calf-foot) so a bent joint has no wedge gap
        ch=[c for c in CHAIN.get(n,[]) if c in names]
        if ch:
            nb=np.isin(own,[names.index(c)+1 for c in ch])
            clip|=(cv2.dilate(m.astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(25,25)))>0)&nb&mask
        k0=k-1;ch=2-(k0//8);sh=((shp[:,:,ch]>>(k0%8))&1)>0
        patch=cv2.erode(m.astype(np.uint8),cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(13,13)))>0   # only inside what the art really covers, so a flat patch never sticks out
        # flat colour for what another part hides: the middle colour of the part's own pixels, away from outlines
        s=art.shape[0]/lab.shape[0];ys,xs=np.where(m);sel=np.random.RandomState(1).choice(len(ys),min(len(ys),4000),replace=False)
        px=art[(ys[sel]*s).astype(int).clip(0,art.shape[0]-1),(xs[sel]*s).astype(int).clip(0,art.shape[1]-1)][:,:3].astype(int)
        lum=px.sum(1);keep=px[(lum>np.percentile(lum,35))] if len(px)>20 else px
        if len(keep)==0: keep=px if len(px) else np.array([[200,150,120]])
        q=(keep//24).astype(int);key=q[:,0]*10000+q[:,1]*100+q[:,2];u,cn=np.unique(key,return_counts=True);mk=u[cn.argmax()]
        col=keep[key==mk].mean(0).astype(int)[::-1]
        parts[n]={'area':area,'clip':poly(clip),'patch':poly(patch),'color':'#%02X%02X%02X'%tuple(col)}
    out['views'][v]={'w':vm['w'],'h':vm['h'],'k':vm['k'],'ax':vm['ax'],'ay':vm['ay'],'art':f'art_{v}.png','iou':vm['iou'],'parts':parts}
    print(v,{n:p['area'] for n,p in parts.items() if p['area']<200})
json.dump(out,open(D+'parts.json','w'),separators=(',',':'));print(os.path.getsize(D+'parts.json')//1024,'KB')
