import sys,os;sys.path.insert(0,os.getcwd())
import forge
from forge import *
for i in (0,2):
 studio(384,384,(6,-8,7),(0,0,1),8.25);forge.s.cycles.samples=5
 if i==0:
  for j in range(3):
   x,y=[(-1.18,.67),(1,1),(.61,-1.11)][j]
   cyl(x,y,.2,1.2,.4,dk,8);cyl(x,y,.98,1.02,1.25,iv,8)
   for h in [.65,1.19]:
    cyl(x,y,h,1.06,.34,deep,8)
    for k in range(8):arc(x,y,h,1.06,1.08,.16,k*T/8,.48,amber)
   cyl(x,y,1.68,1.07,.28,red if j==1 else tin,8);cyl(x,y,1.9,.59,.25,iv,8)
  cyl(-1.18,.67,2.6,.06,1.54,dk);cyl(-1.18,.67,3.4,.105,.19,amber)
 else:
  random.seed(i)
  for j in range(24):
   a=j*2.4;r=2.5*(j/24)**.5;x,y=r*cos(a),r*sin(a)
   h=(3-r)*random.uniform(.65,1.4) if i==1 else random.uniform(.23,1.18)
   o=box(x,y,h*.33,random.uniform(.64,1.48),1.24,h,random.choice(['513D41','7B5149','302735','AB6543'] if i==1 else [blk,deep,tin,'53413F']),.12,a)
   o.rotation_euler.x=random.uniform(-.5,.5)
  if i==2:
   for j in range(7):box(1.7*cos(j),1.63*sin(j),.86,.7,.23,.2,amber,.04,j)
 save(['hab','crag','scrap'][i])
