from orch import *
from title import harp
import sys,os
def arp(s,b,ps,v=.32,st=.5,ins='harp',d=1.4):
    for i,p in enumerate(ps.split()):
        if p!='-': s.note(ins,b+i*st,d,p,v*(1.12 if i==0 else .85+rnd.random()*.2))
def day1():   # G major, wide and unhurried: oboe, then cellos, then everyone
    s=Score(66,29); s.pads(0,['Gsus2','Cmaj7/G','Gsus2','Cmaj7/G'],.26,att=1.1,swell=.35)
    H={'G':'G2 D3 G3 B3 D4 G4 B4 D5','C':'C3 G3 B3 E4 G4 B4 E5 G5','E':'E3 B3 D4 G4 B4 D5 G5 B5','D':'D3 A3 D4 F#4 A4 D5 F#5 A5','A':'A2 E3 G3 C4 E4 A4 C5 E5','B':'B2 F#3 B3 D4 F#4 B4 D5 F#5','F':'F2 C3 A3 C4 F4 A4 C5 F5'}
    a=['G','D/F#','Em7','Cmaj7','G/B','Am7','C','Dsus4']; s.pads(16,a,.30,swell=.25)
    for i,c in enumerate(['G','C','G','C']+a): arp(s,i*4,H[c[0]],.24)
    s.line('ob',16,"D5:2 G5:1 F#5:1 | F#5:1.5 E5:.5 D5:2 | B4:1 D5:1 E5:1.5 G5:.5 | G5:3 E5:1 | D5:1.5 E5:.5 G5:1 B5:1 | A5:1.5 G5:.5 E5:2 | G5:1 E5:1 D5:1 E5:1 | D5:4",.52,swell=.22)
    s.line('fl',28,"B5:.5 A5:.5 G5:1 E5:2",.4,swell=.2); s.line('fl',40,"C6:1 B5:.5 G5:.5 E5:2 | A5:3",.42,swell=.2)
    b=['Em7','Cmaj7','G','D','Em7','A7','C','D']; s.pads(48,b,.42,(('cb',28,43),('bn',43,57),('vla',55,67),('vla',60,74),('vln',67,83)),swell=.22)
    s.line('vc',48,"E3:1 G3:1 B3:2 | C4:1.5 B3:.5 G3:2 | D4:1.5 E4:.5 B3:2 | A3:3 F#3:1 | G3:1 B3:1 E4:2 | E4:1 C#4:1 A3:2 | G3:1 C4:1 E4:1 G4:1 | F#4:4",.68,swell=.22,g=1.35)
    for i,c in enumerate(b): arp(s,48+i*4,H[c[0]] if c!='A7' else 'A2 E3 G3 C#4 E4 A4 C#5 E5',.26)
    s.line('hn',64,"B3:4 | C#4:4 | E4:4 | D4:2 F#4:2",.40,swell=.25); s.swellcym(80,.16,'Median'); s.timp(76,'D3',.14,4)
    c=['G','F','C','G/B','Am7','C','Dsus4','D']; s.pads(80,c,.56,swell=.2)
    s.line('vln',80,"D5:2 G5:1 B5:1 | A5:1.5 G5:.5 F5:2 | E5:1 G5:1 C6:1.5 B5:.5 | B5:2 D5:2 | C5:1 E5:1 G5:1.5 A5:.5 | G5:1.5 E5:.5 C5:2 | A4:1 D5:1 E5:1 G5:1 | F#5:4",.62,swell=.2,g=1.2); s.line('hn',80,"D4:4 | C4:4 | E4:4 | D4:4 | E4:4 | G4:4 | A4:4 | A4:4",.5,swell=.2); s.line('fl',88,"G5:1 B5:1 E6:1.5 D6:.5 | D6:2 G5:2",.5,swell=.2)
    for i,x in enumerate(c): arp(s,80+i*4,H[x[0]],.32)
    s.pads(112,['Gsus2'],.26,each=4,att=.9); arp(s,112,H['G'],.22); s.note('fl',112,4,'D5',.34); s.master('day1',-20)
def day2():   # D lydian, light on its feet: pizzicato, clarinet, marimba, solo of the bassoon
    s=Score(92,40); ch=['D','E/D','D','E/D','Bm7','A','G','A']
    pz={'D':('D3','A3 F#4 A4'),'E':('D3','B3 G#4 B4'),'B':('B2','F#3 D4 A4'),'A':('A2','E3 C#4 A4'),'G':('G2','D3 B3 G4'),'F':('F2','C4 A4 C5'),'C':('C3','G3 E4 G4')}
    form=ch+ch+['F','C','G','D','F','C','E/D','A']+ch+['D','E/D','D','D']
    for i,c in enumerate(form+['D']*0):
        k=8+0; b=8+i*4; lo,up=pz[c[0]]; v=.36 if i<8 else .46
        if i<35: s.note('vcP',b,1.2,lo,v+.1); s.note('vcP',b+2.5,1,lo,v-.04); 
        for q,(o,p) in enumerate(zip((1,1.5,2,3,3.5),(up.split()*2)[:5])): s.note('vlnP',b+o,.6,mid(p)+(12 if mid(p)<55 else 0),v*(.8+.1*(q%2)))
        if i%2==0 or i>=16: s.note('mar',b+.5,1,mid(up.split()[-1]),.30); s.note('mar',b+3,1,mid(up.split()[1]),.26)
    arp(s,0,'D3 A3 E4 F#4 A4 E5 F#5 A5 - - - - A5 F#5 E5 A4',.26); s.pads(0,[('Dsus2',8)],.2,each=8,att=2)
    s.line('cl',8,"-:0 F#4:1.5 A4:.5 G#4:1 E4:1 | F#4:1 D4:1 E4:2 | A4:1.5 B4:.5 C#5:1 A4:1 | B4:4 | D5:1.5 C#5:.5 B4:1 F#4:1 | A4:1 E4:1 A4:2 | B4:1 D5:1 G4:2 | A4:4".replace('-:0 ',''),.56,swell=.18)
    s.line('fl',40,"A5:1.5 F#5:.5 E5:1 D5:1 | E5:1 G#5:1 B5:2 | A5:1 C#6:1 A5:1 F#5:1 | G#5:4 | F#5:1 A5:1 D6:1.5 C#6:.5 | C#6:1 A5:1 E5:2 | D5:1 G5:1 B5:1.5 A5:.5 | A5:4",.56,swell=.18); s.line('bn',40,"D3:4 | E3:4 | F#3:4 | E3:4 | D3:4 | C#3:4 | B2:4 | A2:4",.40,swell=.2)
    s.pads(40,ch,.26,swell=.3); s.pads(72,['F','C','G','D','F','C','E/D','A'],.46,swell=.25); s.line('vln',72,"C5:2 F5:1 A5:1 | G5:3 E5:1 | D5:1.5 G5:.5 B5:2 | A5:3 F#5:1 | A5:1.5 C6:.5 F5:2 | E5:1 G5:1 C6:2 | B5:3 G#5:1 | A5:4",.6,swell=.2,g=1.15); s.line('hn',72,"A3:4 | G3:4 | B3:4 | A3:4 | C4:4 | E4:4 | E4:4 | E4:4",.42,swell=.2)
    s.pads(104,ch,.34,swell=.25); s.line(['ob','cl'],104,"F#5:1.5 A5:.5 G#5:1 E5:1 | F#5:1 D5:1 E5:2 | A5:1.5 B5:.5 A5:1 F#5:1 | G#5:4 | F#5:1.5 E5:.5 D5:1 B4:1 | C#5:1 E5:1 A5:2 | G5:1 F#5:1 D5:2 | E5:4",.5,swell=.18); s.pads(136,[('Dsus2',4),('E/D',4),('D',8)],.24,att=.8,swell=.3); s.line('cl',136,"A4:2 F#4:2 | E4:4 | D4:6",.4,swell=.2); s.note('glk',152,6,'A5',.3); s.master('day2',-20.5)
def night():  # D minor under the stars
    s=Score(54,23); 
    for b,ps in ((0,('A5','D6')),(8,('A5','E6')),(16,('A5','D6')),(24,('Bb5','D6')),(32,('A5','C6')),(40,('A5','D6')),(48,('G5','D6')),(56,('A5','C#6')),(64,('A5','D6')),(72,('Bb5','D6')),(80,('A5','E6'))): 
        for p in ps: s.note('vlnT',b,8,p,.20,att=2.2,rel=1.8,g=.8)
    ch=['Dm','Dm','Bb','Fsus2','Gm','Dm','Bbmaj7','Asus4','Dm','C','Bbmaj7','Am','Gm','Dm','Bbmaj7','A','Dm','Bb','Gm','Dsus2']; s.pads(8,ch,.26,(('cb',26,41),('vc',36,52),('vla',52,64),('vla',57,70),('cl',62,76)),att=1.2,swell=.3)
    H={'D':'D3 - A3 - F4 - A4 E5','B':'Bb2 - F3 - D4 - F4 A4','F':'F2 - C3 - G3 - C4 A4','G':'G2 - D3 - Bb3 - D4 A4','A':'A2 - E3 - D4 - E4 A4','C':'C3 - G3 - E4 - G4 D5'}
    for i,c in enumerate(ch): arp(s,8+i*4,H[c[0]],.27,.5,d=2.4)
    s.line('vc',24-8+0,"A3:2 D4:1.5 E4:.5 | F4:2 E4:1 C4:1 | D4:1.5 C4:.5 Bb3:2 | A3:4 | Bb3:1 D4:1 F4:1.5 G4:.5 | E4:3 D4:1",.60,swell=.25,g=1.3); s.line('ob',44,"A4:1 D5:1 F5:1.5 E5:.5 | E5:1 C5:1 D5:2 | D5:1.5 C5:.5 A4:2 | Bb4:1 A4:1 G4:2 | A4:3",.44,swell=.25); s.line('hn',64,"D4:2 F4:1 E4:1 | C#4:3 A3:1 | D4:1.5 E4:.5 F4:2 | F4:1 D4:1 Bb3:2 | G3:1.5 A3:.5 Bb3:2 | A3:4",.42,swell=.25)
    for b,p in ((6,'E7'),(13,'A6'),(22,'F6'),(31,'D7'),(43,'A6'),(52,'E7'),(61,'C#7'),(70,'A6'),(77,'F6'),(85,'E7')): s.note('glk',b+.25,3,p,.24)
    s.timp(8,'D3',.09); s.timp(40,'D3',.09); s.hit('gongHit_p.wav',4,.10,-.1,.95,.7); s.hit('BDrumNewhit_v2_rr1_Sum.wav',64,.14); s.master('night',-21.5)
def danger(): # D phrygian chase, seamless loop
    s=Score(138,32,tail=4); O={'D':'D3 D3 A3 D3 Eb3 D3 A3 G3','E':'Eb3 Eb3 Bb3 Eb3 G3 Eb3 Bb3 G3','B':'Bb2 Bb2 F3 Bb2 D3 Bb2 F3 D3','A':'A2 A2 E3 A2 Bb2 A2 E3 C#3','G':'G2 G2 D3 G2 Bb2 G2 D3 Bb2','C':'C3 C3 G3 C3 Eb3 C3 G3 Eb3'}
    f='D D Eb D D D Bb A D D Eb D Gm Bb Eb A D D C C Bb Bb Eb A D D Eb D Gm Eb A A'.split()
    for i,c in enumerate(f):
        b=i*4; k=c[0]; big=8<=i<16 or i>=24; mid_=16<=i<24
        for j,p in enumerate(O[k].split()):
            a=1.2 if j in(0,3,6) else .8; s.note('vcS',b+j*.5,.42,p,.60*a); s.note('vlaS',b+j*.5,.42,mid(p)+12,.48*a)
            if big: s.note('vlnS',b+j*.5,.4,mid(p)+24,.46*a)
            if j in(0,3,6): s.note('cbS',b+j*.5,.5,mid(p)-12 if mid(p)>40 else mid(p),.62)
        rt=mid(O[k].split()[0]); 
        s.timp(b,rt+12 if rt<41 else rt,.5 if i%2==0 else .34)
        if i%2: s.timp(b+3,'A2',.32); s.timp(b+3.5,'A2',.38)
        s.hit(f'BDrumNewhit_v{6 if big else 4}_rr{1+i%2}_Sum.wav',b,.55 if big else .40,0,.6,end=3); s.hit(f'Tumba-HitN_v{2+i%2}_rr1_Sum.wav',b+1.5,.22,.3,.5); s.hit(f'LogDrumLo_MedM_v2_rr{1+i%2}_Sum.wav',b+2.5,.16,-.3,.5); s.hit('Tumba-HitN_v2_rr2_Sum.wav',b+3,.2,.3,.5)
        third={'D':(5+3-5,7),'E':(4,7),'B':(4,7),'A':(1,7),'G':(3,7),'C':(3,7)}[k]
        if big or (i%4==3):
            for o in ((0,.5),(1.5,.5)) if i%2==0 else ((0,1),(3,1)):
                s.note('tbaS',b+o[0],o[1],rt,.8); s.note('tbnS',b+o[0],o[1],rt+7 if rt+7<56 else rt,.8); s.note('tbnS',b+o[0],o[1],rt+12,.75)
        if mid_: 
            for x in (rt,rt+7,rt+12): s.note('tbn' if x>40 else 'tba',b,4.1,x,.5,swell=.3)
            for x in third: s.note('vlaT',b,4,rt+12+x,.5,g=.9); s.note('vlnT',b,4,rt+24+x,.5,g=.9)
    T="D4:3 Eb4:1 | F4:2 D4:2 | G4:3 F4:1 | Eb4:2 D4:2"; s.line(['hn'],32,T+" | Bb4:3 A4:1 | F4:2 D4:2 | G4:2 Bb4:2 | A4:4",.86,swell=.1,g=1.2); s.line('hn',64,"A4:4 | D5:4 | C5:3 Bb4:1 | G4:4 | F4:3 G4:1 | D4:4 | Eb4:2 G4:2 | C#4:4",.72,swell=.2); s.line(['hn','tpt'],96,"D5:3 Eb5:1 | F5:2 D5:2 | G5:3 F5:1 | Eb5:2 D5:2 | Bb4:2 D5:2 | G5:4 | E5:4 | C#5:4",.84,swell=.1,g=.95)
    s.swellcym(32,.35); s.swellcym(96,.42,'Median'); s.hit('gongHit_mf.wav',0,.22,-.1,.9); s.swellcym(64,.25); s.master('danger',-17.5,loop=True)
def stings():
    s=Score(80,4,tail=4); s.pads(0,[('D',2),('Cadd9',2),('D',6)],.62,att=.12,swell=.1); s.line('hn',0,"D4:.75 A4:1.25 | G4:.5 E4:.5 G4:1 | A4:6",.8,g=1.1); s.line('vln',0,"F#5:2 G5:2 A5:6",.6); arp(s,0,'D4 F#4 A4 D5 F#5 A5 D6 F#6',.42,.17,d=3); arp(s,4,'D4 A4 D5 F#5 A5 D6',.38,.17,d=3); s.timp(0,'D3',.4); s.timp(4,'D3',.45); s.note('glk',4,4,'A6',.4); s.note('glk',4.5,4,'D7',.36); s.swellcym(4,.28); s.master('s_discover',-17)
    s=Score(76,4,tail=4); s.pads(0,[('G',2),('A',2),('D',6)],.55,att=.2,swell=.15); s.line(['fl','vln'],0,"B4:.5 D5:.5 G5:1 | A5:1 E5:.5 G5:.5 | F#5:6",.6); s.line('hn',4,"F#4:1.5 A4:4",.55); arp(s,0,'G3 B3 D4 G4 A3 C#4 E4 A4',.4,.5,d=2); arp(s,4,'D4 F#4 A4 D5 F#5 A5 D6',.4,.2,d=3); s.timp(4,'D3',.34); s.note('glk',4,4,'F#6',.38); s.master('s_grow',-17.5)
    s=Score(100,4,tail=4); 
    for b,g in ((0,1),(1.5,.8)):
        for i,p in (('tbaS','D2'),('tbnS','A2'),('tbnS','Eb3'),('hnS','D3'),('hnS','Eb3'),('cbS','D2'),('vcS','D2'),('vcS','Eb3')): s.note(i,b,1,p,.95*g)
        s.hit('BDrumNewhit_v7_rr1_Sum.wav',b,.8*g); s.timp(b,'D3',.7*g)
    for p in ('D3','Eb3','A3'): s.note('vcT',2,8,p,.7,att=.5); 
    for p in ('D4','Eb4','G#4'): s.note('vlaT',2,8,p,.6,att=.6); s.note('vlnT',2,8,mid(p)+12,.5,att=.8)
    s.note('tba',1.5,6,'D2',.7); s.hit('gongHit_mf.wav',0,.35,-.1,.9); s.master('s_hunted',-15.5)
    s=Score(58,4,tail=5); s.pads(0,[('Dm',4),('Bb',4),('Gm',4),('Dm',4)],.5,att=.6,swell=.25); s.line('vc',0,"A3:1.5 G3:.5 F3:2 | F3:1.5 E3:.5 D3:2 | D3:1 Bb2:1 G2:2 | D3:4",.72,swell=.2,g=1.2); s.line('hn',8,"Bb3:2 G3:2 | F3:4",.5); s.timp(0,'D3',.4); s.timp(12,'D3',.3); s.hit('BDrumNewhit_v5_rr1_Sum.wav',0,.5); s.hit('gongHit_p.wav',0,.25,-.1,.95,.8); s.master('s_death',-19)
for k in sys.argv[1:] or ['day1','day2','night','danger','stings']: globals()[k]()
