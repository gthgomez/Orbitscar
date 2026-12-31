"""Infrastructure components for the urban kit. Every unit has a ground pivot."""
from industry import *

def civic(i):
    # Distinct roadside transmitters and indicators.
    if i==0:
        sp(.13,.46,.26,graph);sp(.76,.12,1.18,al)
        for z,r,c in [(1.39,.35,graph),(1.57,.32,alarm),(1.8,.27,steel)]:sp(z,r,.22,c)
    elif i==1:
        for j in [-1,1]:
            box(j*.88,0,.55,.19,.26,1.1,steel)
        box(0,0,1.21,2.14,.27,.61,graph)
        for x in [-.56,0,.56]:box(x,-.16,1.21,.13,.06,.48,yellow,.013,-.23)
    elif i==2:
        sp(.15,.58,.3,graph);sp(.93,.081,1.63,copper)
        for j in range(4):box(0,0,1.65-j*.21,1.41-j*.19,.083,.094,al)
    elif i==3:
        plate(0,0,.18,1.11,.74,.36,graph)
        beam((0,0,.28),(.29,0,1.73),.16,.18,al)
        pipe((.29,.29,1.69),(.29,-.29,1.69),.47,steel)
        pipe((.29,-.29,1.69),(.29,-.36,1.69),.36,teal)
    elif i==4:
        for j in [-1,1]:
            box(j*.65,0,.69,.15,.15,1.38,steel)
            box(j*.65,0,1.51,.27,.27,.32,alarm)
        box(0,0,.62,1.34,.14,.12,graph)
        box(0,0,.86,1.34,.14,.12,yellow)
    # Five energy assemblies.
    elif i==5:
        sp(.15,.64,.3,graph);sp(.77,.19,1.1,steel)
        for j in range(3):
            box(0,(j-1)*.58,1.43,2.69,.55,.11,az)
            for k in [-1,0,1]:box(k*.8,(j-1)*.58,1.51,.034,.55,.04,al)
    elif i==6:
        plate(0,0,.44,1.97,1.21,.88,blue)
        for j in [-1,0,1]:
            cyl(j*.57,0,1.02,.16,.23,brass)
            for k in range(3):cyl(j*.57,0,1.23+.13*k,.184,.09,porcelain)
    elif i==7:
        for j in [-1,1]:
            cyl(j*.43,0,.68,.39,1.26,steel)
            cyl(j*.43,0,1.31,.344,.11,teal)
        bus((-.42,0,1.47),(.42,0,1.47),teal,.083)
    elif i==8:
        sp(.26,1.14,.52,graph);sp(.56,.98,.14,brass)
        for j in range(6):
            a=j*T/6
            stud(a,.74,.69,.36,.34,.19,teal)
        sp(.77,.46,.34,blue)
    elif i==9:
        for j in [-1,1]:
            carriage((j*.73,0,0),(j*.73,0,1.46),.19)
        plate(0,0,1.52,1.9,.51,.31,graph)
        box(0,-.27,1.52,1.46,.11,.14,alarm)
    # Five freight assemblies.
    elif i==10:
        plate(0,0,.54,2.61,1.21,1.08,verm)
        for j in [-1,1]:
            box(j*.95,0,.55,.21,1.28,1.19,steel)
    elif i==11:
        for k in [-1,1]:box(0,k*.54,.14,1.71,.21,.27,steel)
        for j in range(5):box((j-2)*.33,0,.33,.27,1.53,.13,brass)
    elif i==12:
        sp(.15,.69,.3,steel)
        beam((0,0,.21),(-.31,0,1.71),.34,.41,yellow)
        box(.41,0,1.73,1.94,.26,.28,graph)
        cyl(1.27,0,1.36,.048,.65,al)
        box(1.27,0,1,.37,.41,.26,yellow)
    elif i==13:
        for j in [-1,1]:
            beam((j*1.2,0,.13),(j*.75,0,.95),.29,1.1,yellow)
        pipe((-1.08,0,.92),(1.08,0,.92),.46,steel)
        pipe((-1.1,0,.92),(-1.16,0,.92),.31,carbon)
    elif i==14:
        for k in range(6):
            y=(k-2.5)*.41
            pipe((-.78,y,.33),(.78,y,.33),.177,al)
        for x in [-.84,.84]:box(x,0,.22,.16,2.61,.44,graph)
    # Five utility assemblies.
    elif i==15:
        sp(.11,.81,.22,graph);sp(.85,.69,1.34,porcelain)
        sp(1.47,.73,.13,az);sp(1.62,.42,.16,al)
    elif i==16:
        for k in [-1,1]:
            pipe((k*.76,0,.09),(k*.76,0,.86),.17,copper)
        pipe((-.9,0,.86),(.9,0,.86),.23,steel)
        cyl(0,0,1.16,.083,.29,brass)
        ring(1.36,.39,verm,6)
    elif i==17:
        plate(0,0,.51,1.33,.79,1.02,blue)
        box(0,-.409,.69,.87,.06,.29,teal)
        box(0,0,1.11,1.58,.94,.18,porcelain)
    elif i==18:
        plate(0,0,.12,1.56,1.56,.24,graph)
        sp(.35,.72,.23,steel)
        for k in range(6):stud(T*k/6,.36,.49,.55,.18,.13,al)
        sp(.59,.17,.21,brass)
    else:
        for k in [-1,1]:
            box(k*1.1,0,.65,.17,.31,1.3,verm)
            beam((k*1.1,0,.21),(-k*1.1,0,1.08),.11,.13,yellow)
            box(k*1.1,0,1.39,.26,.33,.14,live)
