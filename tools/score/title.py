from orch import *
A="D4:1.5 E4:.5 A4:2 | G4:1.5 F#4:.5 E4:2 | D4:1.5 E4:.5 B4:2 | A4:3 F#4:.5 G4:.5 | B4:1.5 C#5:.5 D5:2 | B4:1 A4:1 G4:1 D4:1 | E4:1.5 F#4:.5 G4:1 B4:1 | A4:4"
B="D5:1.5 E5:.5 A5:2 | G5:1.5 F#5:.5 E5:2 | D5:1.5 E5:.5 B4:2 | A4:1 D5:1 F#5:2 | F5:1.5 E5:.5 D5:2 | E5:1.5 F5:.5 G5:2 | F#5:5"
CA=['D','Cadd9/D','G/B','D/A','Bm','G','Em7','Asus4']; CB=['D','Cadd9','G','D/F#','Bb','C','D','D']
def harp(s,b,ch,v=.35,up=True):
    pc={'D':'D3 A3 D4 F#4 A4 D5 F#5 A5','C':'C3 G3 D4 E4 G4 D5 E5 G5','G':'G2 D3 B3 D4 G4 B4 D5 G5','B':'B2 F#3 B3 D4 F#4 B4 D5 F#5','E':'E3 B3 E4 G4 B4 D5 E5 G5','A':'A2 E3 A3 D4 E4 A4 D5 E5','b':'Bb2 F3 Bb3 D4 F4 Bb4 D5 F5'}['b' if ch.startswith('Bb') else ch[0]].split()
    for i,p in enumerate(pc): s.note('harp',b+i*.5,1.2,p,v*(1.1 if i==0 else .75+.04*i))
if __name__=='__main__':
    s=Score(72,25)
    for i,c in enumerate(['D','Cadd9/D','D','Cadd9/D']): harp(s,i*4,c,.38)
    s.pads(0,['Dsus2','Cadd9/D','Dsus2','Cadd9/D'],.24,att=1.2,swell=.4); s.line('fl',4,"A5:1.5 G5:.5 E5:2 | - :0".replace('- :0',''),.42,swell=.2); s.line('fl',12,"D5:1 E5:.5 G5:.5 A5:2",.45,swell=.2); s.line('hn',10,"A3:2 B3:2 | A3:2",.3)
    s.swellcym(16,.16); s.timp(14,'A2',.10,2)
    s.pads(16,CA,.42); s.line(['hn'],16,A,.62,swell=.12); s.line('vc',16,A,.5,-1,swell=.12,g=.8)
    for i,c in enumerate(CA): harp(s,16+i*4,c,.30)
    s.line('ob',40,"D5:2 B4:2 | G4:1.5 A4:.5 B4:2 | C#5:2 E5:2",.38,swell=.2)
    for i in (16,24,32,40): s.timp(i,'D3' if i<40 else 'G2',.20)
    s.timp(44,'A2',.32,4); s.swellcym(48,.42,'Median')
    s.pads(48,CB,.72,swell=.12); s.line(['vln'],48,B,.85,swell=.12,g=1.25); s.line('vln',48,B,.7,-1,g=.8); s.line('tpt',64,"F5:1.5 E5:.5 D5:2 | E5:1.5 F5:.5 G5:2 | F#5:5",.55,-0,g=.8); s.line('hn',48,"F#4:2 A4:2 | E4:2 G4:2 | D4:2 G4:2 | F#4:2 A4:2 | F4:2 Bb4:2 | G4:2 C5:2 | D5:2 A4:3",.74,swell=.1)
    low=['D2','C2','G2','F#2','Bb1','C2','D2'];mdl=[('A2','F#3'),('G2','E3'),('B2','D3'),('A2','D3'),('F2','D3'),('G2','E3'),('A2','F#3')]
    for i,(l,(a,b)) in enumerate(zip(low,mdl)):
        d=4 if i<6 else 5; s.note('tba',48+i*4,d,l,.6); s.note('tbn',48+i*4,d,a,.55); s.note('tbn',48+i*4,d,b,.55); s.timp(48+i*4,{'D2':'D3','C2':'C3','G2':'G2','F#2':'F#2','Bb1':'Bb2'}[l],.5); harp(s,48+i*4,CB[i],.42)
        for k in range(8):
            if i<6: s.note('vlaS',48+i*4+k*.5,.4,{'D2':['D4','A3'],'C2':['C4','G3'],'G2':['D4','B3'],'F#2':['D4','A3'],'Bb1':['D4','Bb3'],'C2':['E4','G3']}[l][k%2],.42)
    s.hit('BDrumNewhit_v5_rr1_Sum.wav',48,.5); s.hit('BDrumNewhit_v5_rr2_Sum.wav',64,.45); s.hit('BDrumNewhit_v6_rr2_Sum.wav',72,.6); s.swellcym(72,.45,'Median'); s.timp(68,'A2',.4,4); s.hit('cymbal-crash1_v2_rr1.wav' if __import__('os').path.exists(P+'cymbal-crash1_v2_rr1.wav') else 'gongHit_mf.wav',72,.28,-.2,.8)
    s.pads(77,['Dsus2','Cadd9/D','D'],.3,att=.8); s.line('flE',80,"D5:1.5 E5:.5 A5:3",.42); s.line('hn',86,"D4:1.5 E4:.5 A4:5",.34); harp(s,80,'C',.3); harp(s,84,'D',.32); harp(s,92,'D',.25); s.note('glk',92,4,'D6',.4)
    s.master('title')
