"""The driver's own proportions: an invented person, mixed from generic shapes."""
from mh import *
OLD=.36
def shape():
    P=BASE.copy(); add=lambda n,w: P.__iadd__(target(n)*w)
    for age,w in(('young',1-OLD),('old',OLD)):
        add(f'macrodetails/caucasian-male-{age}',w)
        add(f'macrodetails/universal-male-{age}-averagemuscle-averageweight',w*.55); add(f'macrodetails/universal-male-{age}-maxmuscle-averageweight',w*.2); add(f'macrodetails/universal-male-{age}-averagemuscle-maxweight',w*.25)
    both=lambda n,w:[add(n.replace('#',s),w) for s in('l','r')]
    add('head/head-square',.3); add('head/head-oval',.25); add('head/head-age-incr',.15); add('head/head-fat-incr',.12)
    add('chin/chin-width-incr',.35); add('chin/chin-prominent-incr',.35); add('chin/chin-cleft-incr',.35); add('chin/chin-bones-incr',.3)
    add('nose/nose-hump-incr',.35); add('nose/nose-scale-horiz-incr',.25); add('nose/nose-point-width-incr',.35); add('nose/nose-scale-vert-incr',.12); add('nose/nose-volume-incr',.2); add('nose/nose-trans-in',.06)
    both('cheek/#-cheek-bones-incr',.35); both('cheek/#-cheek-volume-incr',.2); add('mouth/mouth-scale-horiz-incr',.35); add('mouth/mouth-lowerlip-volume-incr',.25); add('mouth/mouth-laugh-lines-in',.35); add('mouth/mouth-dimples-in',.4)
    both('eyes/#-eye-scale-incr',.3); both('eyes/#-eye-height2-incr',.35); both('eyes/#-eye-eyefold-up',.2); add('eyebrows/eyebrows-trans-up',.35); both('eyes/#-eye-bag-incr',.2); add('eyebrows/eyebrows-trans-forward',.25); add('forehead/forehead-scale-vert-incr',.15); both('ears/#-ear-scale-incr',.15); add('neck/neck-scale-horiz-incr',.25)
    # A little left-right difference: nobody is symmetrical.
    add('eyes/l-eye-height2-decr',.12); add('cheek/r-cheek-volume-incr',.12); add('ears/l-ear-wing-incr',.12); add('mouth/mouth-trans-out',.04)
    return P
U='expression/units/caucasian/'
