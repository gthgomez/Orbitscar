"""Make a catalog of reusable, origin-aware Blender collection and material assets."""
import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parent))
from industry import *

def armor(i):
    k=i%5
    w=1.25+.25*k; d=1.34+.09*(i//5)
    plate(0,0,.072,w,d,.144,graph,.16)
    plate(0,0,.192,w-.06,d-.08,.15,[porcelain,blue,rust,az][i//5],.12+.035*k)
    if i<5:
        box(0,0,.28,w*.35,d*.86,.033,yellow)
        for x in [-1,1]:studcap(x*w*.36,0,.283,.07)
    elif i<10:radiator(0,0,.28,w*.66,1.04,k+3)
    elif i<15:
        for j in range(k+2): box(0,.83*(j/(k+1)-.5),.31,w*.82,.097,.12,steel,.024,-.19)
    else:
        for j in [-1,1]:
            beam((0,-.56,.308),(j*w*.35,.33,.308),.137,.09,white)
            studcap(j*w*.31,.41,.29)
def wheel(i):
    if i<6:
        r=.48+.07*i
        for z,radius,h,col in [(.22,r,.44,carbon),(.41,r*.78,.11,steel),(.46,r*.57,.11,graph),(.516,r*.31,.16,brass)]:
            cyl(0,0,z,radius,h,col,20)
        for j in range(8+i):stud(T*j/(8+i),r,.22,.105,.18,.4,graph)
    else:
        n=i-3; w=.83+i*.05
        for j in range(n):
            y=(j-(n-1)/2)*.31
            box(0,y,.11,w,.29,.22,graph)
            box(0,y,.242,w*.91,.133,.095,steel,.012)
            pipe((-.65*w,y,.123),(.65*w,y,.123),.07,brass,8)
def weapon(i):
    k=i%4
    if i<4:
        magazine(i,0,0,1.25,1.41+.54*(k%2),0,2+k//2,2+k%2)
    elif i<8:
        plate(0,.23,.36,1.43,1.29,.69,graph)
        for j in range(1+k):
            x=(j-k*.5)*.34
            pipe((x,.13,.42),(x,-1.39,.42),.136,steel)
            pipe((x,-1.18,.42),(x,-1.41,.42),.168,brass)
            pipe((x,-1.42,.42),(x,-1.44,.42),.11,carbon)
    elif i<12:
        plate(0,.44,.33,1.2,.84,.64,blue)
        for j in [-1,1]:
            length=1.17+k*.28
            beam((j*.39,.27,.32),(j*.39,-length,.32),.34,.36,porcelain)
            bus((j*.39,.13,.55),(j*.39,-length,.55),teal,.081)
    else:
        sp(.23,.57,.46,inverter)
        iris(0,0,.47,.83+k*.14,k%2)
        ball(0,0,.62,.31+.07*k,mag)
def exhaust(i):
    k=i%5
    if i<5:
        radiator(0,0,.11,1.12+.12*k,1.77,k+4)
        for j in [-1,1]:bus((j*(.65+.06*k),-.75,.19),(j*(.65+.06*k),.75,.19),alarm,.079)
    else:
        for j in [-1,1]:
            x=j*(.27+.034*k);z=.94+.13*k
            pipe((x,0,.03),(x,0,z),.24,steel)
            pipe((x,0,z-.18),(x,0,z+.04),.255,brass)
            cyl(x,0,z+.05,.18,.044,carbon,12)
        plate(0,0,.14,1.55,.82,.28,graph)
def joint(i):
    k=i%4
    if i<4:carriage((0,0,0),(0,0,1.18+.26*k),.19+k*.03)
    elif i<8:
        sp(.18,.48+.09*k,.36,carbon)
        sp(.36,.39+.09*k,.21,brass)
        sp(.49,.25+.06*k,.24,steel)
        for j in range(4+k):studcap((.42+.08*k)*cos(T*j/(4+k)),(.42+.08*k)*sin(T*j/(4+k)),.388)
    else:
        for j in [-1,1]:bus((j*.2,0,.11),(j*.2,.19,1.04+.34*k),[teal,alarm,mag,live][k],.105)
        plate(0,0,.09,.91,.61,.18,steel)
def socket_base(i):
    k=i%5;n=[4,6,8,12,16][k]
    sp(.12,1.8,.24,graph,n);shell(.36,1.64,1.45,.24,steel,n)
    sp(.51,1.27,.09,[teal,alarm,mag][i//5],n)
    sp(.65,1.21,.18,carbon,n)
    if i>=5:
        for j in range(n):
            a=T*j/n
            stud(a,1.68,.34,.54,.54,.48,brass)
            if i>=10:foil(a,1.68,.604,carbon)
def salvage(i):
    k=i%5
    if i<5:
        extr('Shorn edge',[(-.65,-.44),(.41+.12*k,-.44),(.49,.02),(.04,-.07),(.16,.53),(-.61,.51)],.11,rust,(0,0,.063),.014)
        for j in range(k+1):studcap(-.51,.34-.14*j,.13)
    elif i<10:
        for j in range(2+k):
            a=.83*j
            arc(0,0,.153,.62,1,.27,a,.71,[graph,steel,copper][j%3])
    else:
        for j in range(k+2):
            x=(j-(k+1)*.5)*.24
            pipe((x,-.42,.12),(x,.49+.14*sin(j*7),.13+.17*abs(sin(j))),.11,copper if j%2 else steel)
        box(0,-.27,.14,.27*(k+2),.13,.31,carbon)

from civic import civic
groups=[('Armor',20,armor),('Drive',12,wheel),('Weapon',16,weapon),('Engine',10,exhaust),('Joint',12,joint),('Foundation',15,socket_base),('Salvage',15,salvage),('Civic',20,civic)]
def main():
    scene();s=f.s;palette()
    entries=[]
    for label,count,create in groups:
        for i in range(count):
            old=set(s.objects)
            create(i)
            objs=sorted(set(s.objects)-old,key=lambda e:e.name)
            col=bpy.data.collections.new(f'{label} {i+1:02}')
            s.collection.children.link(col)
            n=len(entries)
            delta=Vector(((n%10-4.5)*4.5,(n//10-5.5)*4.5,0))
            for o in objs:
                col.objects.link(o)
                for container in list(o.users_collection):
                    if container!=col:container.objects.unlink(o)
                if not o.parent:o.location+=delta
            col.instance_offset=delta
            col.asset_mark()
            col.asset_data.description=f'OrbitScar {label} in meters. Z up, forward along negative Y.'
            col.asset_data.tags.new(label)
            entries.append(dict(name=col.name,group=label,parts=len(objs),origin=list(delta)))
        print(label,len(entries),flush=True)
    finishes={}
    for name,c in codes.items():
        m=ag.material(c);m.name=name;m.asset_mark();m.asset_data.tags.new('OrbitScar')
        finishes[name]=dict(hex=c,nodes=len(m.node_tree.nodes))
    s.camera.data.ortho_scale=50
    s.camera.location=Vector((0,-49,72))
    s.camera.rotation_euler=(-s.camera.location).to_track_quat('-Z','Y').to_euler()
    s['note']='Recenter any asset via its collection instance offset. Authored in metres.'
    ag.snapshot(D/'spire/Industrial.blend')
    (D/'spire/parts.json').write_text(json.dumps(dict(parts=entries,materials=finishes),indent=1))
main()
