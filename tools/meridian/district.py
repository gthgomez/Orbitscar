"""AGES / Blender authored infrastructure and exposed columnar basalt."""
import os,sys
sys.path.insert(0,os.getcwd())
from industrial import *

def site(k=7.8,h=1.53):
 f.studio(336,336,(7,-7,7.7+h),(0,0,h),k)
 f.s.cycles.samples=6;f.s.world.color=(.41,.43,.51)
 wear([steel,RUST,white])
 spark(aqua,(.03,.89,1));spark('FEAE4B',(1,.32,.07))
 lamp((-3,3,6),320,(.68,.78,1),2.5)

def platform():
 sp(.11,2.56,.22,dk,8);sp(.26,2.37,.19,steel,8)
 for i in range(8):stud(i*T/8,2.24,.38,.42,.59,.18,BRASS)
def quarter():
 site();platform()
 for y in [-.64,.64]:
  for j in range(2):
   z=.85+j*1.16;x=j*.44-.14
   box(x,y,z,3.62-j*.64,1.17,1.18,white,.23)
   box(x,y,z,3.76-j*.64,1.21,.51,steel,.1)
   for i in range(5-j):
    box(x+(i-(4-j)*.5)*.61,y,z,.42,1.247,.27,'FEAE4B' if (i+j)%3 else aqua,.035)
   for side in [-1,1]:
    box(x+side*(1.48-j*.35),y,z,.14,1.27,1.2,RUST,.05)
    box(x+side*(1.8-j*.32),y,z,.23,.83,.81,deep,.07)
  box(0,y,2.65,1.44,.81,.16,tin,.041)
  for i in range(6):box(i*.21-.52,y,2.75,.11,.67,.1,dk,.01)
 cyl(-1.75,-.48,2.16,.22,1.56,tin);cyl(-1.75,-.48,2.94,.21,.16,amber)
 for j in range(5):box(-.92,-1.43-j*.21,.53-j*.09,.9,.25,.15,steel)
 save('cantina')

def radio():
 site(8.4,1.97);platform()
 sp(.91,1.77,1.23,RUST,12);sp(1.22,1.8,.41,dk)
 for i in range(12):stud(T*i/12,1.78,1.22,.1,.61,.19,amber)
 shell(1.64,1.8,1.11,.53,white);sp(2,1,.4,tin)
 for sign in [-1,1]:beam((.1+sign*.75,0,2),(.1+sign*.75,0,3.3),.34,.37,BRASS)
 # Parabolic collector in a tilted frame.
 root=(0,0,3.11);tilt=.68
 def tiltpt(x,y,z):return (x,y*cos(tilt)-z*sin(tilt),root[2]+z*cos(tilt)+y*sin(tilt))
 for i in range(20):
  a=i*T/20;b=a+T/20-.016
  vs=[tiltpt(r*cos(t),r*sin(t),r*r*.19) for r in [.13,.85,1.36,1.94] for t in [a,b]]
  o=geo('Collector',vs,[(j,j+2,j+3,j+1) for j in [0,2,4]],white if i%5 else RUST)
  o.modifiers.new('Thickness','SOLIDIFY').thickness=.052
  if not i%5:pipe(vs[6],tiltpt(0,0,1.47),.041,steel)
 pipe(tiltpt(0,0,0),tiltpt(0,0,1.58),.13,tin);pipe(tiltpt(0,0,1.5),tiltpt(0,0,1.72),.21,aqua)
 save('comms')
def crane():
 site(9.55,2.22)
 box(0,0,.15,4.4,3.3,.31,deep);box(0,0,.4,4.28,3.16,.2,tin)
 for i in range(3):
  x=(-1,0,1)[i]
  box(x,-.72,.99,.93,1.25,1,[RUST,steel,iv][i],.081)
  for j in range(4):box(x-.34+.22*j,-1.36,.95,.05,.06,.86,dk)
 for sign in [-1,1]:
  for j in [-1,1]:beam((sign*1.92,-.3+j*1.16,.46),(sign*1.92,.27,3.83),.22,.33,BRASS)
  box(0,.24+sign*.36,3.9,6.3,.24,.29,RUST,.056)
  box(0,.24+sign*.36,4.54,6.3,.16,.19,BRASS)
  for i in range(14):
   beam((-3+i*.43,.24+sign*.36,3.92+(.55 if i%2 else 0)),(-3+(i+1)*.43,.24+sign*.36,3.92+(0 if i%2 else .55)),.09,.09,white)
  cyl(sign*2.83,.2,4.71,.13,.27,amber)
  pipe((1.13+sign*.39,.21,3.97),(1.13+sign*.39,.21,2.35),.036,coal)
 box(1.13,.21,2.35,1.09,1.04,.26,BRASS);box(1.13,.21,1.82,.86,.92,.89,RUST,.09)
 box(-1.62,-.46,3.36,1.05,1.23,1.12,steel,.15)
 box(-1.62,-.46,3.47,1.09,1.24,.44,aqua,.09)
 save('rig')
def power():
 site(7.85,1.58);platform()
 for y in [-1.07,1.07]:
  for x in [-1.17,0,1.17]:
   cyl(x,y,.78,.16,1,steel)
   box(x,y,1.42,1.13,1.86,.17,pale)
   for i in range(3):
    for j in range(5):box(x+(i-1)*.34,y+(j-2)*.34,1.53,.31,.316,.09,['2B4975','266983','345598'][(i+j)%3],.01)
   cyl(x,y*1.86,1.53,.061,.09,aqua)
 for x,h in [(-.74,3.44),(-1.51,2.71)]:
  cyl(x,0,h/2,.21,h,steel,16)
  for j in range(3):cyl(x,0,h-j*.31,.22,.15,RUST if j else amber)
 save('substation')
def rocks(i):
 site(6.5,.85);r=Random(127*i+3)
 palette=['352736','503A43','745157','976650','AE7751','583943','513349']
 for j in range(40):
  a=r.random()*T
  radius=(r.random()*.65+.11 if j<6 else r.random()*.22+.065)
  rad=r.uniform(.1,1.4) if j<6 else r.uniform(1.18,2.21)
  x,y=rad*cos(a),rad*sin(a)
  h=r.uniform(.8,2.5) if j<6 else r.uniform(.24,.8)
  if j==0:x,y,radius,h=0,0,1.36,1.42+i*.49
  vs=[];k=r.randint(5,9);slant=r.uniform(-.41,.31)
  for z,scale in [(0,1.36),(.31,1),(.91,.64),(1,.49)]:
   for n in range(k):
    angle=T*n/k;r1=radius*scale*r.uniform(.82,1.17)
    vs.append((x+r1*cos(angle)+z*h*.19,y+r1*sin(angle),max(0,z*h+z*slant*cos(angle)*radius)))
  sides=[(m*k+n,m*k+(n+1)%k,(m+1)*k+(n+1)%k,(m+1)*k+n) for m in range(3) for n in range(k)]
  ag.mesh('Column',vs,sides+[tuple(range(3*k,4*k))],palette,[r.choice([0,1,5,6]) for _ in range(k)]+[r.choice([1,2,5]) for _ in range(k)]+[r.choice([2,3,4]) for _ in range(k)]+[3])
 if i==2:
  for j in range(5):
   pipe((.71,-1.13-j*.02,.3+j*.26),(.73,-1.16+j*.03,.54+j*.26),.045,amber)
  lamp((.64,-1.44,.81),7,(1,.2,.04),.36)
 save('scar'+str(i))
if __name__=='__main__':
 quarter();radio();crane();power()
 for n in range(3):rocks(n)
