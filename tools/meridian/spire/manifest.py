"""Merge the 48 authored Blender projections with the 72 older rig projections."""
import json
from math import pi, sin, cos, hypot
from pathlib import Path
HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
NAMES = ('arc_projector', 'scatter_coil', 'snare_lattice')
def legacy(t, l, j):
    theta = (j-1)*pi/4
    def uv(x,y,z):
        u = (x*cos(theta)-y*sin(theta))/7.85
        v = (8.71*(x*sin(theta)+y*cos(theta)) + 12*(z-1.74))/(hypot(8.71,12)*7.85)
        return [round(.5+u,6),round(.5-v,6)]
    # local emitters from foundry.lance, salvo and veil respectively.
    if t==0:
        xs = [k*(.36+.056*l) for k in (-1,1)]
        y,z = -2.14-l*.26, 3.58+l*.39
    elif t==1:
        xs = [0] if l==0 else [-.8-.22*l, .8+.22*l]
        y,z = -1.21*cos(.41), 2.24+.3*l+1.21*sin(.41)
    else:
        xs,y,z = [0],0,3.04+.32*l
    return {'ground':uv(0,0,0), 'axis':uv(0,0,1), 'muzzle':uv(0,y,z), 'discharge':[uv(x,y,z) for x in xs], 'source':'recipe'}
def compile_sockets():
    result = {}
    for t,family in enumerate(NAMES):
        for l in range(5):
            stem = family + str(l)
            master = json.loads((HERE/(stem+'.json')).read_text()) if l>=3 else {}
            for j in range(8):
                key = stem+('d'+str(j) if j else '')
                result[key] = master[key] if l>=3 else legacy(t,l,j)
    return result
if __name__=='__main__':
    result = compile_sockets()
    (ROOT/'tower-sockets.json').write_text(json.dumps(result,separators=(',',':'))+'\n')
    print(len(result),'directional entries')
