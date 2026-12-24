"""Original motorcycle in metres. Blender Z up, Y forward."""
import bpy, math, os
from mathutils import Vector as V
from math import sin,cos,pi
bpy.ops.wm.read_factory_settings(use_empty=True)
M={}
def mat(name,color,metal=0,rough=.35):
 m=bpy.data.materials.new(name)
 m.diffuse_color=(*color,1)
 m.use_nodes=True
 shader=m.node_tree.nodes.get('Principled BSDF')
 shader.inputs['Base Color'].default_value=(*color,1)
 shader.inputs['Metallic'].default_value=metal
 shader.inputs['Roughness'].default_value=rough
 m.metallic=metal
 m.roughness=rough
 M[name]=m
mat('Paint',(.76,.005,.012),.32,.19)
mat('Flash',(.92,.94,1),.23,.25)
mat('Carbon',(.018,.021,.029),.48,.33)
mat('Rubber',(.009,.009,.012),0,.72)
mat('Titanium',(.38,.4,.46),.82,.26)
mat('Ohlins',(.83,.38,.045),.76,.22)
mat('Visor',(.018,.067,.135),.74,.11)
mat('Leather',(.024,.022,.028),.03,.54)
mat('Lamp',(1,.005,.02),.12,.15)
mat('Trim',(.27,.019,.025),.26,.32)
mat('Slick',(.018,.017,.02),0,.56)
mat('Heat',(.21,.17,.12),.76,.29)
mat('Screen',(.12,.2,.26),.23,.16)
def begin(name,origin=(0,0,0)):
 global verts,faces,colors,part,pivot
 part=name;pivot=V(origin);verts=[];faces=[];colors=[]
def end():
 mesh=bpy.data.meshes.new(part)
 mesh.from_pydata([v-pivot for v in verts],[],faces)
 palette=list(dict.fromkeys(colors))
 for k in palette:mesh.materials.append(M[k])
 for p,k in zip(mesh.polygons,colors):
  p.material_index=palette.index(k);p.use_smooth=True
 o=bpy.data.objects.new(part,mesh);bpy.context.collection.objects.link(o);o.location=pivot
def skin(k,rings,closed=False):
 n=len(rings[0]);i=len(verts)
 for ring in rings:verts.extend(ring)
 for j in range(len(rings)-1+int(closed)):
  u=i+j*n;v=i+(j+1)%len(rings)*n
  for a in range(n):
   b=(a+1)%n;faces.append((u+a,u+b,v+b,v+a));colors.append(k)
 if not closed:
  faces.extend([tuple(reversed(range(i,i+n))),tuple(range(v,v+n))]);colors.extend([k,k])
def angles(n):
 return [2*pi*j/n for j in range(n)]
def tube(k,a,b,r,t=None,n=None):
 a,b=V(a),V(b);z=(b-a).normalized();x=z.orthogonal().normalized();y=z.cross(x)
 skin(k,[[p+(x*cos(f)+y*sin(f))*s for f in angles(n or seg)] for p,s in [(a,r),(b,t or r)]])
def oval(k,x,y,z,w,l,h):
 skin(k,[[V((x+w*cos(f)*cos(a),y+l*sin(f)*cos(a),z+h*sin(a))) for f in angles(seg)] for a in [-1.56+3.12*i/(seg//2) for i in range(seg//2+1)]])
def hull(k,rows,s=0):
 # sections from tail to nose, width, vertical half-height, lateral centre
 def power(a):return math.copysign(abs(a)**.65,a)
 skin(k,[[V(((r[4]*s if len(r)>4 else 0)+w*power(cos(f)),y,z-h*power(sin(f)))) for f in angles(seg)] for r in rows for y,z,w,h in [r[:4]]])
def ring(k,x,y,z,r,w,h):
 skin(k,[[V((x-w*sin(a),y+(r+h*cos(a))*cos(f),z+(r+h*cos(a))*sin(f))) for a in angles(seg)] for f in angles(seg*3)],True)
# Curved cross sections for the slicks. The winding must point away from the axle.
def tyre(y,front):
 w=.064 if front else .104
 profile=[(0,.32),(.28,.317),(.57,.306),(.80,.29),(.946,.265),(1,.248),(.96,.232),(.79,.217),(.56,.211),(0,.211)]
 if lod==2:profile=profile[::2]+[profile[-1]]
 profile=profile+[(-t,r) for t,r in profile[-2:0:-1]]
 skin('Slick',[[V((w*t,y+r*cos(f),.32+r*sin(f))) for t,r in profile[::-1]] for f in angles(seg*3)],True)

# Tapered cross sections around the bone. The outer panel follows the bend
# and the piping is part of the same surface, without stacked cylinders.
def limb(a,b,s,rows):
 axis=(b-a).normalized()
 outward=V((s,0,0));outward=(outward-axis*outward.dot(axis)).normalized()
 across=axis.cross(outward)
 n=[32,16,8][lod]
 rings=[]
 for t,r,h,bulge,_ in rows:
  centre=a.lerp(b,t)+bulge*outward
  rings.append([centre+outward*(cos(f)*r)+across*(sin(f)*h) for f in angles(n)])
 first=len(colors)
 skin('Paint',rings)
 for i,(t,r,h,bulge,k) in enumerate(rows[:-1]):
  for j in range(n):
   u=cos((j+.5)*2*pi/n)
   edge=-.28+.32*sin(t*5)
   material='Leather' if u<edge else k
   if lod<2 and abs(u-edge)<.088:material='Trim'
   colors[first+i*n+j]=material
 if not lod:
  for side in (-1,1):
   seam=[]
   for t,r,h,bulge,k in rows[1:-1]:
    f=side*math.acos(-.28+.32*sin(t*5))
    seam.append(a.lerp(b,t)+outward*(bulge+cos(f)*(r+.001))+across*(sin(f)*(h+.001)))
   for a1,b1 in zip(seam,seam[1:]):tube('Trim',a1,b1,.0017,n=5)

def slider(s,point,w,l,h):
 # Replaceable hard protector with a flat wear surface.
 x,y,z=point
 for k,offset,depth,width,height in [('Leather',0,.025,1,1),('Trim',.022,.013,.93,.91),('Carbon',.033,.013,.81,.82)]:
  tube(k,(x+s*offset,y,z),(x+s*(offset+depth),y,z),w*width,w*width*.94)
  for v in verts[-seg*2:]:
   v.y=y+(v.y-y)*l/w
   v.z=z+(v.z-z)*height*h/w
 if not lod:
  for u in (-1,0,1):
   tube('Titanium',(x+s*.046,y-l*.47,z+u*h*.33),(x+s*.046,y+l*.23,z+u*h*.33),.002,n=6)

for lod,seg in enumerate([26,12,6]):
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete()
 for front in [True,False]:
  y=.72 if front else -.72
  begin('Front' if front else 'Rear',(0,y,.32))
  tyre(y,front)
  ring('Carbon',0,y,.32,.215,.062,.015)
  tube('Titanium',(-.115,y,.32),(.115,y,.32),.036)
  if lod<2:
   for s in [-1,1]:
    ring('Paint',s*.06,y,.32,.214,.004,.004)
    x=s*.065
    if front or s<0:
     r=.144 if front else .1
     ring('Titanium',x,y,.32,r,.005,.024)
     if not lod:
      for f in angles(32):
       tube('Carbon',(x,y+r*cos(f),.32+r*sin(f)),(x+s*.007,y+r*cos(f),.32+r*sin(f)),.004,n=6)
   if lod==0:
    for s in [-1,1]:
     x=s*(.066 if front else .101)
     ring('Rubber',x*.92,y,.32,.28,.002,.003)
     for a in angles(10):
      ca,sa=cos(a),sin(a)
      tube('Ohlins',(s*.072,y+.125*ca,.32+.125*sa),(s*.08,y+.125*ca,.32+.125*sa),.007,n=6)
      tube('Titanium',(s*.077,y+.05*ca,.32+.05*sa),(s*.083,y+.05*ca,.32+.05*sa),.006,n=6)
    if not front:
     for a in angles(41):
      tube('Ohlins',(-.103,y+.1*cos(a),.32+.1*sin(a)),(-.103,y+.11*cos(a),.32+.11*sin(a)),.006,n=5)
   for f in angles(10):
    tube('Carbon',(0,y,.32),(0,y+.213*cos(f),.32+.213*sin(f)),.015,.009,6)
  end()
 begin('Frame')
 hull('Carbon',[(-.52,.62,.053,.04),(-.32,.53,.13,.16),(-.08,.46,.19,.25),(.26,.51,.197,.26),(.49,.64,.128,.16)])
 hull('Paint',[(-.87,.918,.06,.025),(-.8,.916,.144,.045),(-.56,.868,.174,.075),(-.345,.801,.167,.043),(-.22,.759,.104,.018)])
 hull('Carbon',[(-.83,.881,.123,.022),(-.59,.809,.13,.047),(-.25,.737,.107,.041)])
 hull('Lamp',[(-.855,.894,.085,.011),(-.826,.894,.105,.014)])
 hull('Leather',[(-.49,.829,.139,.032),(-.365,.798,.158,.037),(-.106,.788,.14,.026)])
 hull('Paint',[(-.18,.789,.114,.034),(-.055,.851,.18,.109),(.102,.884,.209,.144),(.25,.9,.188,.113),(.387,.874,.123,.061)])
 hull('Carbon',[(-.285,.204,.128,.044),(.07,.22,.19,.076),(.33,.31,.173,.129),(.42,.42,.12,.064)])
 hull('Paint',[(.35,.845,.196,.054),(.56,.891,.254,.096),(.74,.924,.226,.103),(.918,.912,.167,.071),(1.009,.908,.098,.029)])
 hull('Screen',[(.35,1.076,.164,.019),(.49,1.041,.182,.087),(.67,1.007,.162,.076),(.824,.977,.12,.015)])
 hull('Carbon',[(.939,.898,.091,.034),(1.02,.909,.072,.018)])
 for s in [-1,1]:
  hull('Paint',[(-.249,.245,.023,.055,.143),(-.04,.367,.043,.198,.176),(.214,.517,.049,.31,.198),(.397,.593,.058,.277,.203),(.53,.765,.055,.159,.212),(.713,.898,.037,.089,.206)],s)
  hull('Flash',[(-.197,.246,.01,.012,.17),(.02,.31,.013,.046,.218),(.22,.388,.014,.048,.246),(.401,.526,.011,.014,.26)],s)
  hull('Carbon',[(.037,.566,.01,.021,.206),(.18,.676,.015,.072,.244),(.365,.72,.01,.037,.259),(.477,.764,.009,.008,.263)],s)
  hull('Carbon',[(.595,.85,.027,.014,.247),(.676,.84,.127,.013,.242),(.844,.855,.119,.012,.22),(.94,.88,.04,.008,.167)],s)
  hull('Flash',[(.74,.948,.011,.011,.224),(.885,.939,.018,.014,.181),(.975,.931,.006,.003,.121)],s)
  hull('Flash',[(-.811,.928,.008,.012,.141),(-.61,.881,.012,.023,.176),(-.479,.84,.007,.006,.172)],s)
  tube('Titanium',(s*.127,-.72,.32),(s*.14,-.12,.442),.036,.073,8)
  tube('Carbon',(s*.134,-.72,.336),(s*.141,-.275,.531),.022,.047,8)
  tube('Carbon',(s*.146,-.206,.472),(s*.151,.347,.808),.061,.072,8)
  tube('Titanium',(s*.158,-.26,.413),(s*.249,-.26,.413),.021)
  tube('Carbon',(s*.08,.433,.927),(s*.301,.347,.885),.022)
  tube('Ohlins',(s*.094,.629,.584),(s*.094,.452,.952),.035)
  if lod<2:
   tube('Titanium',(s*.12,-.75,.34),(s*.179,-.74,.34),.018)
   for j in range(3):
    tube('Carbon',(s*.246,.315,.6+j*.033),(s*.279,.469,.632+j*.033),.009,.005,6)
   for i in range(6):
    tube('Titanium',(s*.137,-.094+i*.046,.29),(s*.139,-.086+i*.046,.19),.019)
  tube("Carbon",(s*.136,-.667,.827),(s*.142,-.107,.604),.029,.039)
  tube("Titanium",(s*.132,-.377,.744),(s*.14,-.132,.472),.018)
  tube("Ohlins",(s*.051,-.367,.575),(s*.052,-.207,.732),.037)
  tube("Carbon",(s*.121,.3,.823),(s*.069,.428,.882),.034)
  oval("Carbon",s*.292,.348,.883,.025,.026,.023)
  if lod<2:
   for j in range(7):
    oval("Ohlins",s*.052,-.367+j*.022,.575+j*.022,.049,.026,.02)
   for j in range(4):
    tube("Titanium",(s*.211,-.13+.055*j,.292+.032*j),(s*.23,-.13+.055*j,.292+.032*j),.006)
  if lod<2:
   # Front brake ducts, bar guards, seat cowling and lower wing.
   hull('Carbon',[(.491,.74,.018,.012,.208),(.582,.73,.11,.015,.218),(.74,.766,.087,.009,.221),(.775,.79,.016,.005,.228)],s)
   hull('Paint',[(-.784,.89,.036,.023,.144),(-.643,.875,.046,.054,.151),(-.49,.829,.021,.022,.15)],s)
   tube('Carbon',(s*.363,.661,.843),(s*.314,.598,.731),.012,.009,8)
   tube('Carbon',(s*.3,.344,.893),(s*.327,.446,.924),.011,n=8)
   tube('Titanium',(s*.171,.398,.921),(s*.293,.407,.913),.008,n=8)
   tube('Carbon',(s*.09,.951,.928),(s*.171,.659,1.016),.009,n=8)
   hull('Carbon',[(-.80,.70,.061,.009,.06),(-.61,.71,.075,.015,.059),(-.426,.625,.041,.013,.067)],s)
   tube('Titanium',(s*.092,.358,.88),(s*.083,.435,1.011),.009,n=8)
   if lod==0:
    for j in range(13):
     tube('Rubber',(s*(.189+j*.008),.359-j*.001,.89),(s*(.193+j*.008),.359-j*.001,.89),.024,n=9)
    for j in range(22):
     tube('Titanium',(s*.121,.403,.368+j*.012),(s*.02,.403,.368+j*.012),.003,n=5)
    if s==1:
     for j in range(8):
      tube('Heat',(s*.226,-.435-j*.032,.37+j*.0188),(s*.226,-.441-j*.032,.374+j*.0188),.071-j*.001,n=14)
    for j in range(11):
     tube('Carbon',(s*(.043+j*.007),.94,.907),(s*(.041+j*.007),.994,.91),.004,n=5)
  # Tail winglets, hollow carbon ducts and fasteners.
  if lod<2:
   hull('Carbon',[(-.841,.944,.034,.007,.123),(-.78,.948,.069,.009,.139),(-.643,.908,.045,.009,.148),(-.576,.884,.01,.004,.161)],s)
   hull('Trim',[(-.839,.952,.004,.018,.155),(-.77,.951,.006,.029,.204),(-.642,.91,.005,.014,.19)],s)
   hull('Paint',[(-.846,.915,.017,.024,.1),(-.79,.925,.026,.043,.125),(-.67,.88,.021,.037,.155)],s)
   hull('Carbon',[(-.838,.91,.022,.011,.1),(-.822,.921,.026,.019,.109)],s)
   for j in range(3):
    hull('Trim',[(.183,.527+.043*j,.003,.008,.247),(.325,.583+.043*j,.005,.014,.261),(.402,.63+.043*j,.003,.003,.265)],s)
   if not lod:
    for yy,zz in [(.31,.386),(.355,.595),(.405,.677),(.414,.765),(.642,.874)]:
     tube('Titanium',(s*.252,yy,zz),(s*.261,yy,zz),.007,n=8)
     tube('Carbon',(s*.261,yy,zz),(s*.262,yy,zz),.003,n=6)
  # Side exhaust and collector on the clutch side, chain on the other.
  if s==1:
   tube('Heat',(.164,-.06,.231),(.22,-.422,.354),.038,.053)
   tube('Carbon',(.22,-.422,.354),(.23,-.711,.527),.072,.061)
   tube('Heat',(.23,-.711,.527),(.23,-.738,.544),.062,.056)
   tube('Rubber',(.23,-.738,.544),(.23,-.743,.547),.048)
   if lod<2:
    for j in range(3):
     a=V((.22,-.422,.354));b=V((.23,-.711,.527))
     u=[.08,.72,.92][j]
     tube('Titanium',a.lerp(b,u),a.lerp(b,u+.035),.074-u*.011)
  elif lod<2:
   hull('Carbon',[(-.816,.39,.01,.014,.126),(-.723,.443,.022,.014,.127),(-.434,.509,.019,.011,.14),(-.31,.53,.012,.007,.142)],s)
   tube('Titanium',(-.156,-.72,.32),(-.18,-.72,.32),.036,n=6)
 # Tail silencer, safety light strip and rear camera pod.
 tube('Carbon',(0,-.504,.709),(0,-.798,.807),.082,.071)
 tube('Heat',(0,-.798,.807),(0,-.838,.823),.071,.063)
 tube('Rubber',(0,-.838,.823),(0,-.842,.825),.053)
 if lod<2:
  tube('Titanium',(0,-.843,.825),(0,-.846,.826),.043)
  tube('Rubber',(0,-.846,.826),(0,-.848,.827),.039)
  hull('Carbon',[(-.873,.946,.044,.022),(-.787,.971,.05,.024),(-.758,.96,.036,.009)])
  for j in range(-5,6):
   tube('Lamp',(j*.012,-.863,.902),(j*.012,-.876,.902),.005,n=8)
  tube('Titanium',(0,-.873,.954),(0,-.879,.954),.016)
  tube('Visor',(0,-.879,.954),(0,-.882,.954),.012)
 if lod<2:
  for z in [.26,.38]:tube('Ohlins',(-.107,-.72,z),(-.107,-.125,z+.105),.009,n=6)
  ring('Ohlins',-.106,-.72,.32,.112,.006,.011)
  tube('Titanium',(0,.093,1.017),(0,.093,1.031),.067)
  tube('Carbon',(0,.093,1.031),(0,.093,1.035),.05)
  for a in angles(6):
   tube('Carbon',(.058*cos(a),.093+.058*sin(a),1.031),(.058*cos(a),.093+.058*sin(a),1.035),.004,n=6)
  if not lod:
   for j in range(42):
    for z in [.21,.43]:
     tube('Ohlins',(-.11,-.72+j*.014,z+.002*j),(-.119,-.72+j*.014,z+.002*j),.006,n=6)
 end()
 begin('Fork')
 for s in [-1,1]:
  tube('Titanium',(s*.094,.72,.319),(s*.094,.555,.724),.024)
  tube('Carbon',(s*.094,.727,.299),(s*.094,.684,.432),.042,.033)
  oval('Ohlins',s*.086,.59,.395,.035,.038,.071)
  if lod<2:
   tube('Rubber',(s*.112,.59,.395),(s*.139,.537,.696),.006,n=6)
   hull('Carbon',[(.455,.32,.02,.023,.101),(.537,.292,.034,.045,.095),(.674,.32,.026,.051,.101),(.711,.339,.014,.031,.103)],s)
   for j in range(3):tube('Titanium',(s*.11,.685,.45+j*.018),(s*.11,.683,.46+j*.018),.027,n=10)
 hull('Paint',[(.488,.562,.057,.007),(.657,.652,.085,.024),(.764,.659,.084,.019),(.936,.588,.066,.007)])
 end()
 begin('Rider',(0,-.335,.874))
 oval('Leather',0,-.318,.907,.186,.201,.111)
 hull('Paint',[(-.413,.949,.102,.049),(-.356,.982,.157,.088),(-.261,1.008,.158,.121),(-.156,1.069,.161,.128),(.011,1.12,.19,.136),(.107,1.143,.211,.125),(.184,1.165,.17,.1),(.241,1.171,.082,.062)])
 hull('Trim',[(-.372,.988,.071,.047),(-.275,1.105,.096,.063),(-.186,1.173,.12,.064),(-.074,1.213,.123,.062),(.027,1.237,.089,.047),(.093,1.231,.043,.018)])
 oval('Leather',0,.18,1.201,.113,.135,.093)
 for s in [-1,1]:
  oval('Paint',s*.174,.099,1.138,.092,.111,.094)
  oval('Carbon',s*.21,.086,1.176,.068,.092,.062)
  oval('Trim',s*.224,.092,1.191,.057,.076,.041)
  oval('Flash',s*.23,.085,1.201,.047,.063,.033)
  tube('Flash',(s*.125,-.15,1.201),(s*.188,.057,1.222),.014,.028)
  tube('Leather',(s*.084,-.302,1.073),(s*.146,-.153,1.167),.012,.025)
  if lod<2:
   for j in range(6):
    y=-.381+j*.014
    tube('Leather',(s*.051,y,1.03+j*.009),(s*.131,y,1.01+j*.009),.007,n=8)
   for j in range(4):
    tube('Carbon',(s*.232,.021+j*.023,1.23),(s*.249,.033+j*.023,1.22),.004,n=6)
 end()
 begin('Helmet',(0,.29,1.264))
 # Smooth full-face shell, chin guard, rubber edging and swept iridium shield.
 hull('Paint',[(.113,1.287,.033,.039),(.134,1.289,.095,.086),(.178,1.288,.136,.128),(.256,1.288,.154,.157),(.327,1.281,.153,.157),(.406,1.244,.129,.124),(.466,1.19,.084,.066),(.485,1.174,.043,.028)])
 hull('Carbon',[(.17,1.174,.065,.016),(.25,1.147,.128,.021),(.369,1.134,.129,.019),(.463,1.14,.078,.016)])
 hull('Carbon',[(.281,1.283,.156,.036),(.333,1.282,.16,.061),(.419,1.276,.136,.071),(.482,1.262,.093,.062),(.498,1.25,.04,.034)])
 hull('Visor',[(.294,1.283,.16,.023),(.333,1.282,.163,.052),(.42,1.276,.14,.064),(.485,1.262,.096,.054),(.504,1.25,.042,.029)])
 hull('Trim',[(.435,1.145,.096,.013),(.475,1.16,.071,.022),(.492,1.162,.041,.018)])
 if lod<2:
  hull('Carbon',[(.468,1.175,.041,.012),(.497,1.172,.028,.009)])
  for j in range(-2,3):tube('Rubber',(j*.009,.498,1.166),(j*.009,.498,1.178),.002,n=5)
 hull('Carbon',[(.082,1.316,.099,.009),(.14,1.331,.126,.014),(.205,1.349,.118,.016)])
 hull('Flash',[(.081,1.323,.1,.004),(.124,1.334,.126,.006)])
 if lod<2:
  for s in [-1,1]:
   tube('Carbon',(s*.144,.315,1.269),(s*.16,.315,1.269),.026)
   tube('Titanium',(s*.161,.315,1.269),(s*.164,.315,1.269),.011)
   tube('Carbon',(s*.057,.21,1.414),(s*.059,.33,1.426),.013,.018)
   tube('Flash',(s*.094,.14,1.245),(s*.151,.257,1.234),.011,.005)
   for j in range(3):
    oval('Carbon',s*(.026+.015*j),.137,1.211+j*.006,.006,.014,.006)
 end()
 for s in [-1,1]:
  shoulder=V((s*.19,.103,1.134));elbow=V((s*.299,.026,.841));hand=V((s*.253,.344,.89))
  hip=V((s*.131,-.313,.867));knee=V((s*.224,.009,.649));foot=V((s*.206,-.283,.474))
  begin('Upper'+str(s),shoulder)
  limb(shoulder,elbow,s,[(-.16,.045,.054,0,'Paint'),(-.06,.08,.08,0,'Paint'),(.1,.088,.09,0,'Paint'),(.28,.082,.084,.002,'Flash'),(.34,.08,.081,.002,'Trim'),(.38,.078,.079,.002,'Paint'),(.57,.071,.074,.003,'Paint'),(.75,.064,.069,.004,'Trim'),(.87,.061,.071,.004,'Paint'),(1,.062,.066,0,'Paint'),(1.11,.039,.041,0,'Leather')])
  if lod<2:slider(s,elbow+V((s*.047,-.005,0)),.048,.054,.042)
  end()
  begin('Sleeve'+str(s),elbow)
  limb(elbow,hand,s,[(-.14,.043,.039,0,'Paint'),(-.05,.061,.061,.003,'Paint'),(.12,.068,.07,.004,'Paint'),(.26,.067,.068,.004,'Flash'),(.35,.063,.065,.003,'Paint'),(.5,.056,.058,0,'Trim'),(.57,.055,.057,0,'Leather'),(.6,.063,.066,0,'Leather'),(.67,.062,.062,0,'Flash'),(.72,.058,.06,0,'Paint'),(.88,.049,.048,0,'Leather'),(1,.042,.044,0,'Leather')])
  if lod<2:
   for j in range(5):
    q=elbow.lerp(hand,.41+.033*j)
    tube('Leather',q,q+(hand-elbow)*.013,.061-.0015*j,n=14)
  end()
  begin('Glove'+str(s),hand)
  oval('Leather',*hand,.058,.081,.055)
  oval('Paint',hand.x,hand.y-.008,hand.z+.032,.061,.061,.035)
  if lod<2:
   for j in range(4):
    x=hand.x+s*(j*.022-.033)
    tube('Leather',(x,.375,.913),(x,.392,.871),.014,n=8)
    oval('Carbon',x,.355,.945,.012,.02,.012)
  end()
  begin('Leg'+str(s),hip)
  limb(hip,knee,s,[(-.18,.047,.061,0,'Leather'),(-.09,.084,.101,0,'Leather'),(.04,.096,.117,0,'Leather'),(.14,.099,.122,.003,'Trim'),(.18,.1,.121,.005,'Paint'),(.32,.102,.114,.008,'Paint'),(.55,.093,.104,.005,'Flash'),(.61,.089,.098,.005,'Paint'),(.77,.081,.089,.002,'Paint'),(.88,.075,.082,.001,'Trim'),(1,.075,.085,0,'Leather'),(1.13,.052,.059,0,'Leather')])
  if lod<2:slider(s,knee+V((s*.065,-.006,.002)),.067,.071,.056)
  end()
  begin('Shin'+str(s),knee)
  limb(knee,foot,s,[(-.16,.044,.043,0,'Leather'),(-.04,.071,.071,0,'Leather'),(.12,.076,.079,0,'Paint'),(.28,.074,.089,.003,'Paint'),(.35,.072,.088,.003,'Leather'),(.40,.078,.09,.003,'Flash'),(.46,.076,.089,.003,'Trim'),(.54,.072,.085,.003,'Leather'),(.77,.056,.064,.004,'Paint'),(.88,.054,.057,.003,'Carbon'),(1,.055,.062,0,'Leather')])
  if lod<2:
   q=knee.lerp(foot,.65)
   oval('Carbon',q.x+s*.047,q.y,q.z,.022,.066,.053)
   for j in range(4):tube('Rubber',knee.lerp(foot,.73+j*.04),knee.lerp(foot,.743+j*.04),.063-j*.002,n=12)
  end()
  begin('Boot'+str(s),foot)
  hull('Rubber',[(-.386,.435,.048,.014,.21),(-.336,.421,.064,.019,.21),(-.25,.408,.058,.015,.21),(-.144,.40,.067,.013,.208),(-.083,.424,.037,.011,.204)],s)
  hull('Leather',[(-.383,.472,.046,.039,.21),(-.325,.48,.064,.071,.21),(-.251,.471,.065,.078,.21),(-.135,.437,.066,.045,.207),(-.079,.434,.034,.022,.204)],s)
  hull('Paint',[(-.39,.476,.044,.033,.21),(-.35,.482,.065,.04,.21),(-.273,.462,.065,.025,.21)],s)
  if lod<2:
   tube('Titanium',(s*.268,-.167,.416),(s*.261,-.104,.425),.009,n=8)
   tube('Flash',(s*.265,-.298,.469),(s*.28,-.298,.469),.027)
   tube('Carbon',(s*.281,-.298,.469),(s*.284,-.298,.469),.016)
   for j in range(4):tube('Rubber',(s*.16,-.19-.015*j,.478+j*.009),(s*.26,-.19-.015*j,.478+j*.009),.007,n=8)
  end()
 if not lod:
  bpy.context.preferences.filepaths.save_version=0
  bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('neon.blend'))
 bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/models/moto%d.glb'%lod),export_format='GLB',export_materials='EXPORT',export_yup=True)
