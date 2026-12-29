# who plays whom. pools are event numbers from ev.txt; rates < 1 slow the animal down (bigger throat)
BULL=[0,1,43,44,26,42]; COW=[2,3,8,12,16,33,35,37,40,36]; RUM=[79,80,84,85,82,83,86,66,67,63,65,126,124,99,59,61,117,112]; GRUNT=[103,110,111,134,92,114,115,116,118,122,129,136,106]; SQUEAL=[74,131,70,113,137,135,127,73]
SNORE=[412,415,418,419,423,414,429,428,410,413]; DGROWL=[197,208,177,200,199,198,230,226]; BARK=[191,192,195,196,215,247,248,234,249,251,267,212,176,237]; CATF=[280,281,282,286,287,288,290,275]; CAW=[319,320,346,343,336,315,349,341,317]; ROO=[361,363,364,366,367,370,371,373,374,377,378,365]
HEN=[380,384,387,391,392,394,395,396,399,400,401,404]; TURK=[406,394,385]; SHEEP=[143,153,156,163,168,160,152,161,167]; HISS=[89,93,88,275]; OLDGOAT=[153,156,163,160]
BIGW={'Roar':1,'Roaring cats':1,'Wild animals':.7,'Animal':.5}; BIGA={'Speech':.7,'Music':.6,'Vehicle':.45,'Moo':.35,'Oink':.6,'Pig':.4,'Bark':.7,'Dog':.4,'Sheep':.7,'Cat':.5,'Crying':.8,'Screaming':.3,'Burping':.8,'Fart':1,'Snoring':.6,'Siren':.6,'Alarm':.5,'Engine':.5,'Crow':.5,'Chicken':.6,'Child speech':.7,'Horse':.3}
RAPW={'Wild animals':1,'Animal':.8,'Roar':.4,'Squawk':.6,'Hiss':.3,'Growling':.3}; RAPA={**{k:v for k,v in BIGA.items() if k not in('Vehicle',)},'Meow':.7,'Caw':.3,'Groan':.4,'Grunt':.15,'Bellow':.4,'Laughter':.6,'Baby cry':.8,'Whistling':.4,'Vehicle':.4}
HERW={'Animal':1,'Wild animals':.8,'Livestock':.4,'Grunt':.4}; HERA={**BIGA,'Roar':0,'Vehicle horn':.6,'Baby cry':.7}; HERA.pop('Roar')
SAUW={'Animal':1,'Wild animals':1,'Whale vocalization':1}; HERA.update({'Roaring cats':.45,'Moo':.28,'Oink':.45,'Pig':.25,'Growling':.2}); SAUA={**HERA,'Moo':.2,'Roaring cats':.5}
SMLW={'Bird':1,'Wild animals':1,'Animal':.6,'Squawk':.8}; SMLA={'Speech':.8,'Music':.6,'Crying':.8,'Baby cry':.8,'Chicken':.35,'Crow':.3,'Dog':.6,'Cat':.5,'Oink':.5,'Vehicle':.4,'Siren':.6,'Alarm':.5,'Screaming':.4,'Sheep':.5,'Fart':1,'Crowing':.6}
J={'car':(BIGW,BIGA),'rap':(RAPW,RAPA),'her':(HERW,HERA),'sau':(SAUW,SAUA),'sml':(SMLW,SMLA)}
# id: judge, base rate, big?, call length, body(long), short, low, grit, edge, options
S={
 'rex':  dict(j='car',r=.47,len=(2.8,3.6),long=BULL,short=[59,61,63,65,42,43,0,96,79],low=RUM[:6]+SNORE[:4],grit=RUM[:4],edge=[131,74,282,137],sub=(.9,.5),lo=30,drive=2.4),
 'spino':dict(j='car',r=.40,len=(2.8,3.8),long=[428,429,1,43,85,79],short=[63,65,117,112,429,42],low=SNORE,grit=SNORE[:5]+[85],edge=[89,93,74],sub=(.9,.5),lo=30,drive=2.2),
 'allo': dict(j='car',r=.62,len=(1.9,2.6),long=BULL+[79,84],short=[59,61,63,65,96,42,125,128],low=RUM[:6],grit=RUM[:4]+[197],edge=[282,288,131,74],sub=(.6,.5),lo=36,drive=2.3),
 'carno':dict(j='car',r=.66,len=(1.5,2.2),long=[0,1,43,177,200,84,197],short=[63,59,128,125,191,196,96],low=RUM[:6],grit=[84,197,208,86],edge=[343,336,282,74],sub=(.6,.5),lo=38,drive=2.6),
 'yuty': dict(j='car',r=.60,len=(2.2,3.0),long=[1,43,33,37,0,200,202],short=[42,59,63,196,267],low=RUM[:6],grit=RUM[:4],edge=[281,290,363,131],sub=(.7,.5),lo=34,drive=2.0,bend=.12),
 'raptor':dict(j='rap',r=.80,len=(.8,1.3),long=[74,137,387,346,336,315,208,197,131,113],short=[137,70,346,191,192,195,73,135,75,391,344],low=[86,88,83,92,122,184,196],grit=[84,86,197,79],edge=[346,315,336,74],sub=(.25,.5),lo=90,drive=2.2,b2=1.0),
 'dilo': dict(j='rap',r=.86,len=(1.1,1.7),long=[391,387,370,363,361,336,315,400],short=[384,400,401,380,360,372,375,391,389,345],low=[83,87,406,396,122],grit=[86,84,111],edge=[315,346,387],sub=None,lo=110,drive=1.5,bend=.12),
 'compy':dict(simple=.85,j='sml',r=1.45,len=(.5,.9),long=[400,384,387,391,404,336,315],short=[380,381,401,400,317,384],low=[399,384,396,400],grit=None,edge=[319],sub=None,lo=300,drive=1.2,mono=1),
 'ovi':  dict(simple=.7,j='sml',r=.98,len=(.7,1.3),long=[391,387,404,400,392,384,336,406],short=[384,400,401,341,389,380,317],low=[399,396,406,384],grit=[86,111],edge=[343,319],sub=None,lo=160,drive=1.4),
 'thes': dict(simple=.85,j='sml',r=1.22,len=(.5,.9),long=[317,341,384,400,343,319,404],short=[341,337,380,401,317,384],low=[399,396,384],grit=None,edge=[319,391],sub=None,lo=240,drive=1.2,mono=1),
 'quetz':dict(j='rap',r=.64,len=(1.3,1.9),long=[336,346,319,343,315,387,281,126],short=[341,344,337,346,319,137],low=[83,111,122,406],grit=[84,86,79],edge=[319,343,281,74],sub=(.3,.5),lo=70,drive=2.2,b2=1.0),
 'ptera':dict(j='sml',simple=.8,r=.86,len=(1.0,1.6),long=[315,336,346,319,314,387],short=[309,310,311,312,313,316,317,344,345,341,337],low=[399,406,83,396],grit=[86,84],edge=[315,336],sub=None,lo=140,drive=1.4),
 'trike':dict(j='her',r=.56,len=(1.6,2.3),long=[33,37,40,12,126,43,134],short=[92,116,122,59,31,103],low=GRUNT,grit=[84,79,110],edge=[131,137,89],sub=(.7,.5),lo=34,drive=2.0),
 'styra':dict(j='her',r=.72,len=(1.3,1.9),long=[33,37,35,126,134,100],short=[92,116,122,61,58],low=GRUNT,grit=[84,86,111],edge=[131,137],sub=(.5,.5),lo=44,drive=2.0),
 'anky': dict(j='her',r=.52,len=(1.2,1.8),long=[134,110,126,129,103,111],short=[114,115,117,112,92],low=GRUNT+SNORE[:3],grit=[79,85,110],edge=[89,74],sub=(.8,.5),lo=32,drive=2.0),
 'stego':dict(j='her',r=.48,len=(2.0,2.8),long=[40,37,2,16,134,43],short=[31,103,116,92,112],low=GRUNT+[85],grit=[110,79,111],edge=[89,131],sub=(.8,.5),lo=32,drive=1.8),
 'para': dict(j='her',r=.52,len=(2.4,3.2),long=[35,12,36,33],short=[31,36,53,33],low=[134,110,3,103],grit=[111],edge=[371,373,363],sub=(.5,.5),lo=40,drive=1.5,tube=(92,.42),bend=.10),
 'igua': dict(j='her',r=.58,len=(1.7,2.4),long=[33,37,40,36,2],short=[31,103,36,92],low=GRUNT,grit=[84,110],edge=[131,163],sub=(.6,.5),lo=36,drive=1.8,tube=(140,.3)),
 'pachy':dict(j='her',r=.66,len=(.8,1.2),long=[163,153,156,100,99],short=[161,152,101,98],low=GRUNT,grit=[84,86],edge=[131,137],sub=(.3,.5),lo=60,drive=2.0),
 'galli':dict(simple=.5,j='rap',r=.84,len=(.8,1.3),long=[387,391,153,160,356,382,384],short=[384,400,401,389,380,381,152],low=[406,396,399,122],grit=[111,86],edge=[315,387],sub=None,lo=90,drive=1.5),
 'theri':dict(j='her',r=.50,len=(1.9,2.6),long=[163,126,33,134,391,43],short=[61,92,101,161],low=GRUNT+[85],grit=[79,85,84],edge=[343,281,336],sub=(.7,.5),lo=34,drive=2.0),
 'alamo':dict(j='sau',r=.34,len=(4.2,5.4),long=[12,35,33,40,16,3],short=[31,8,36,2],low=[85,134,410,413,3],grit=[85,412],edge=[371,37],sub=(1.0,.5),lo=24,drive=1.5,tube=(46,.16),bend=.10),
 'brachio':dict(j='sau',r=.30,len=(4.6,5.8),long=[35,40,12,2,37],short=[31,8,3],low=[85,410,413,134],grit=[79,412],edge=[366,33],sub=(1.0,.5),lo=24,drive=1.5,tube=(38,.16),bend=.10),
 'diplo':dict(j='sau',r=.42,len=(3.2,4.2),long=[33,37,2,3,16],short=[31,8,36],low=[134,110,85,103],grit=[85,111],edge=[163,363],sub=(.9,.5),lo=28,drive=1.6,tube=(60,.12)),
}
RM={i:.72 for i in SQUEAL+[75,76,74]}; RM.update({i:.85 for i in DGROWL+BARK})
