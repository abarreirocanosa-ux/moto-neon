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
 skin(k,[[V((x+w*sin(a),y+(r+h*cos(a))*cos(f),z+(r+h*cos(a))*sin(f))) for a in angles(seg)] for f in angles(seg*3)],True)
for lod,seg in enumerate([26,12,6]):
 bpy.ops.object.select_all(action='SELECT');bpy.ops.object.delete()
 for front in [True,False]:
  y=.72 if front else -.72
  begin('Front' if front else 'Rear',(0,y,.32))
  ring('Rubber',0,y,.32,.264,.066 if front else .101,.056)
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
 hull('Visor',[(.35,1.076,.164,.019),(.49,1.041,.182,.087),(.67,1.007,.162,.076),(.824,.977,.12,.015)])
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
    for j in range(8):
     tube('Titanium',(s*.226,-.435-j*.032,.37+j*.0188),(s*.226,-.441-j*.032,.374+j*.0188),.071-j*.001,n=14)
    for j in range(11):
     tube('Carbon',(s*(.043+j*.007),.94,.907),(s*(.041+j*.007),.994,.91),.004,n=5)
  # exhaust
  tube('Titanium',(s*.164,-.06,.231),(s*.22,-.422,.354),.038)
  tube('Carbon',(s*.22,-.422,.354),(s*.23,-.711,.527),.072,.061)
  tube('Titanium',(s*.23,-.711,.527),(s*.23,-.738,.544),.062,.056)
  tube('Rubber',(s*.23,-.738,.544),(s*.23,-.743,.547),.048)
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
 hull('Leather',[(-.372,.988,.071,.047),(-.275,1.105,.096,.063),(-.186,1.173,.12,.064),(-.074,1.213,.123,.062),(.027,1.237,.089,.047),(.093,1.231,.043,.018)])
 oval('Leather',0,.18,1.201,.113,.135,.093)
 for s in [-1,1]:
  oval('Paint',s*.179,.092,1.138,.092,.116,.099)
  oval('Carbon',s*.21,.086,1.176,.068,.092,.062)
  oval('Flash',s*.222,.092,1.196,.06,.076,.045)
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
 hull('Visor',[(.282,1.282,.155,.023),(.328,1.281,.159,.053),(.419,1.276,.131,.066),(.475,1.262,.093,.058),(.495,1.25,.04,.031)])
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
  tube('Paint',shoulder,elbow,.089,.066)
  tube('Flash',shoulder.lerp(elbow,.28),shoulder.lerp(elbow,.39),.086,.084)
  tube('Leather',shoulder.lerp(elbow,.64),elbow,.077,.07)
  oval('Carbon',*elbow,.072,.077,.074)
  oval('Flash',elbow.x+s*.044,elbow.y,elbow.z,.035,.057,.048)
  end()
  begin('Sleeve'+str(s),elbow)
  tube('Paint',elbow,hand,.071,.047)
  tube('Leather',elbow.lerp(hand,.52),hand,.063,.051)
  tube('Flash',elbow.lerp(hand,.55),elbow.lerp(hand,.62),.065,.064)
  if lod==0:
   for j in range(5):tube('Carbon',elbow.lerp(hand,.19+j*.05),elbow.lerp(hand,.211+j*.05),.07-j*.001,n=10)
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
  tube('Paint',hip,knee,.108,.083)
  tube('Leather',hip.lerp(knee,.14),hip.lerp(knee,.36),.109,.105)
  tube('Flash',hip.lerp(knee,.38),hip.lerp(knee,.47),.105,.1)
  oval('Leather',*knee,.091,.092,.081)
  oval('Flash',knee.x+s*.067,knee.y,knee.z,.036,.076,.063)
  end()
  begin('Shin'+str(s),knee)
  tube('Leather',knee,foot,.078,.05)
  tube('Paint',knee.lerp(foot,.29),knee.lerp(foot,.76),.078,.058)
  tube('Flash',knee.lerp(foot,.31),knee.lerp(foot,.42),.079,.077)
  if lod<2:
   for j in range(4):tube('Carbon',knee.lerp(foot,.52+j*.041),knee.lerp(foot,.54+j*.041),.073-j*.002,n=9)
  end()
  begin('Boot'+str(s),foot)
  oval('Carbon',s*.21,-.226,.43,.062,.141,.032)
  oval('Leather',s*.21,-.232,.451,.065,.132,.057)
  oval('Paint',s*.209,-.301,.478,.068,.071,.054)
  oval('Flash',s*.209,-.353,.477,.059,.02,.029)
  end()
 if not lod:
  bpy.context.preferences.filepaths.save_version=0
  bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('neon.blend'))
 bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/models/moto%d.glb'%lod),export_format='GLB',export_materials='EXPORT',export_yup=True)
