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
mat('Plate',(.86,.018,.02),.2,.26)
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
 # Each flank has a separate UV island to keep lettering upright on both
 # sides. Split at face boundaries so no polygon crosses the whole atlas.
 if lod<2 and (part.startswith('Body') or part=='Frame'):
  layer=mesh.uv_layers.new(name='Fairing',do_init=False)
  plate=[mesh.vertices[v].co.y for f,k in zip(mesh.polygons,colors) if k=='Plate' for v in f.vertices]
  if plate: start,span=min(plate),max(plate)-min(plate)
  for face,k in zip(mesh.polygons,colors):
   if k not in ('Paint','Plate','Carbon'):continue
   left=face.center.x<0
   for index in face.loop_indices:
    x,y,z=mesh.vertices[mesh.loops[index].vertex_index].co
    if k=='Plate':uv=(.5-x/.217,(y-start)/span)
    elif k=='Carbon':uv=((x-y)*6,1-z*6)
    else:uv=((512-465*y if left else 1536+465*y)/2048,z*420/512)
    layer.data[index].uv=uv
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

# Model-space bodywork. The five packages share the tyre contact patches,
# steering and seat, but each has its own exterior in all three exports.
def rounded(x,e=.48):
 return math.copysign(abs(x)**e,x)

def loft(k,rows,e=.52):
 # Horizontal stations: height, trailing edge, leading edge, half beam.
 count=(32,16,8)[lod]
 skin(k,[[V((w*rounded(cos(a),e),.5*(rear+front+(front-rear)*rounded(sin(a),e)),z))
          for a in angles(count)] for z,rear,front,w in rows])

def blade(s,k,a,b,chord,sweep,z,drop,thickness):
 # Span-wise airfoil, with a round leading edge and thin trailing edge.
 stations=[]
 for u in (0,.12,.68,.94,1):
  x=a+(b-a)*u
  mid=sweep[0]+sweep[1]*u
  scale=chord*(1-.32*u)
  h=z+drop*(.28*u+.72*u*u)
  stations.append([V((s*x,mid+scale*cos(t),h+.033*scale*cos(t)+s*thickness*sin(t)*(1+.43*cos(t))*(1-.38*u)))
                    for t in angles((14,10,6)[lod])])
 skin(k,stations)

# Values refer to the order in season.ts (Ducati, Aprilia, KTM, Yamaha, Honda).
def fairing(i):
 begin('Body'+str(i))
 beam=(.249,.258,.234,.246,.239)[i]
 nose=(.937,.884,.954,.921,.917)[i]
 height=(.85,.814,.869,.821,.86)[i]
 inlet=(.083,.113,.063,.078,.09)[i]
 flare=(.369,.378,.348,.337,.359)[i]
 lip=(.005,.034,-.012,.013,-.009)[i]
 tail=(.995,.965,1.012,.948,.987)[i]
 reach=(-.88,-.846,-.816,-.872,-.832)[i]
 cut=(-.254,-.193,-.225,-.16,-.209)[i]
 corner=(.5,.65,.38,.76,.53)[i]
 # The keel wraps the sump, with the front set behind the rotating tyre.
 loft('Carbon',[(.112,-.157,.266,.108),(.124,-.251,.31,.149),(.159,-.314,.347,.184),
  (.206,-.313,.359,.199),(.295,cut,.36,.208),(.366,-.132,.359,.214)],.44)
 loft('Paint',[(.175,-.282,.325,.174),(.197,-.293,.37,.19),(.249,cut-.025,.382,.207),
  (.34,cut+.014,.38,.216),(.419,cut+.045,.365,.216),(.533,cut+.124,.393,.222),
  (.625,cut+.201,.445,.223),(.713,.107,.505,.204),(.757,.18,.51,.183)],corner)
 # Pressed flanks cut back around the front tyre. Their wide outer faces
 # carry the side graphics and bevel inboard at the cooling outlet.
 for s in (-1,1):
  side=beam-.048
  hull('Paint',[(cut,.309,.009,.061,.185),(cut+.081,.398,.022,.17,.19),
    (.04,.47,.03,.254,side-.014),(.167,.489,.037,.302,side),
    (.274,.508,.049,.297,side),(.373,.544,.041,.271,side+.01),
    (.445,.654,.036,.166,side+.015),(.523,.721,.026,.097,side+.01),
    (.645,.783,.018,.041,side-.009)],s)
  hull('Carbon',[(.086,.563,.004,.007,beam-.015),(.19,.62,.009,.043,beam-.004),
    (.332,.677,.012,.056,beam+.001),(.42,.719,.009,.035,beam+.005),
    (.501,.766,.005,.006,beam+.004)],s)
  hull('Trim',[(.222,.563,.007,.004,beam),(.361,.613,.011,.015,beam+.001),
    (.472,.696,.006,.003,beam+.005)],s)
  hull('Carbon',[(cut-.036,.186,.004,.004,.164),(.023,.216,.017,.041,.207),
    (.272,.25,.031,.064,.209),(.366,.27,.012,.019,.212)],s)
  # Wing stacks and endplates, different span and chord for each package.
  blade(s,'Carbon',.147,flare,.117,(nose-.181,-.053),height+.006,-.025+lip,.013)
  blade(s,'Trim',.179,flare-.002,.092,(nose-.182,-.049),height-.077,-.004,.012)
  if i in (1,2,4):blade(s,'Carbon',.183,flare-.029,.084,(nose-.206,-.058),height-.119,-.011,.008)
  if i!=3:
   hull('Paint',[(nose-.32,height-.052,.004,.013,flare-.01),
     (nose-.291,height-.04,.008,.042,flare),(nose-.216,height-.039,.008,.043+lip/2,flare),
     (nose-.165,height-.016,.005,.018,flare-.003)],s)
  if lod<2:
   blade(s,'Carbon',.218,beam+.056,.084,(.393,-.042),.459+.021*i,-.029,.009)
   for j in range((2,3,1,2,3)[i]):
    hull('Carbon',[(.266,.52+j*.028,.005,.003,beam-.003),(.357,.554+j*.028,.012,.008,beam+.005),
      (.409,.598+j*.028,.004,.004,beam+.009)],s)
   for y,z in ((.294,.386),(.369,.594),(.406,.702)):
    tube('Titanium',(s*(beam-.009),y,z),(s*(beam+.01),y,z),.006,n=8)
 # Nose, central ram-air opening and lip, top deck and arched windscreen.
 hull('Paint',[(.29,.775,.151,.039),(.433,.811,.216,.074),(.561,height+.012,beam,.101),
  (.706,height+.023,beam-.024,.105),(nose-.093,height+.011,.171,.098),
  (nose-.031,height+.01,.145,.078),(nose,height+.009,.108,.056)])
 hull('Plate',[(.527,height+.103,.091,.013),(.634,height+.119,.108,.023),
   (nose-.128,height+.098,.106,.019),(nose-.047,height+.073,.092,.017),
   (nose+.001,height+.036,.082,.009)])
 hull('Carbon',[(nose-.035,height-.005,inlet+.027,.045),(nose+.011,height-.007,inlet+.019,.041),
  (nose+.017,height-.005,inlet+.005,.035)])
 hull('Rubber',[(nose+.016,height-.005,inlet,.03),(nose+.019,height-.005,inlet,.028)])
 if not lod:
  for j in range(-4,5):tube('Carbon',(.18*inlet*j,nose+.02,height-.028),(.18*inlet*j,nose+.02,height+.016),.002,n=5)
 # Curved open screen made from two shells joined along the edges.
 screen=[]
 for y,w,h in [(.349,.167,.187),(.458,.18,.178),(.536,.175,.149),(.635,.15,.105),(.742,.126,.041),(.802,.104,.015)]:
  z=height+.043+.094*(y-.35)
  arc=[V((w*cos(t),y+.031*sin(t),z+h*sin(t))) for t in [pi*j/seg for j in range(seg+1)]]
  screen.append(arc[::-1]+[p-V((0,0,.003)) for p in arc])
 skin('Screen',screen)
 # Seat kick, rear subframe, aerodynamic tail and wing fences.
 hull('Carbon',[(reach,.866,.067,.034),(-.778,.842,.127,.067),(-.637,.812,.142,.077),
               (-.484,.777,.144,.048),(-.242,.752,.108,.036)])
 hull('Paint',[(reach,tail-.063,.092,.036),(reach+.025,tail-.062,.132,.068),
    (-.718,tail-.075,.15,.079),(-.633,.883,.151,.071),(-.556,.852,.149,.061),(-.463,.808,.133,.026)])
 for s in (-1,1):
  if lod<2:
   tube('Carbon',(s*.168,.35,height+.044),(s*.178,.55,height+.062),.006,n=8)
   tube('Carbon',(s*.178,.55,height+.062),(s*.102,.805,height+.084),.006,n=8)
   hull('Flash',[(reach+.028,tail-.09,.003,.004,.132),(-.735,.917,.009,.016,.149),(-.548,.849,.005,.005,.151)],s)
  if i in (0,2,4):
   hull('Paint',[(reach,tail-.023,.008,.019,.148),(reach+.026,tail-.011,.013,.047,.158),
    (-.685,tail-.055,.015,.048,.161),(-.603,.899,.007,.012,.151)],s)
   if i==0:blade(s,'Carbon',.105,.188,.087,(-.749,.003),tail-.007,-.004,.008)
  else:
   blade(s,'Carbon',.093,.204,.082,(-.738,-.017),tail-.029,-.021,.009)
   if i==1:blade(s,'Trim',.097,.191,.076,(-.74,-.023),tail-.067,-.021,.009)
 if lod<2:
  hull('Carbon',[(reach-.008,tail-.04,.041,.016),(reach+.06,tail-.006,.048,.025),(-.725,tail-.018,.033,.009)])
  for j in range(-5,6):
   tube('Lamp',(j*.012,reach-.001,tail-.068),(j*.012,reach-.013,tail-.068),.005,n=8)
  tube('Titanium',(0,reach-.008,tail-.035),(0,reach-.017,tail-.035),.014)
  tube('Visor',(0,reach-.017,tail-.035),(0,reach-.021,tail-.035),.01)
 end()

def leathers(fit):
 # Three athletic fits meet the same shoulder and hip pivots on the rig.
 begin('Rider'+str(fit),(0,-.335,.874))
 waist=(.14,.153,.163)[fit]
 chest=(.183,.196,.202)[fit]
 back=(0,.009,.014)[fit]
 sections=[(-.494,.909,.038,.049),(-.471,.926,.129,.086),(-.412,.938,.181,.113),
  (-.364,.946,.187,.134),(-.301,.969,.173,.129),(-.253,.996,.154,.118),
  (-.209,1.016,waist+.004,.12),(-.169,1.04,waist,.119),(-.13,1.061,waist+.001,.123),
  (-.094,1.078,waist+.012,.13),(-.019,1.104,chest-.013,.141),
  (.038,1.123,chest+.003,.148),(.104,1.132,.207,.142),(.147,1.146,.192,.117),
  (.192,1.157,.143,.092),(.228,1.178,.083,.061)]
 n=(40,24,12)[lod]
 rings=[]
 for index,(y,z,w,h) in enumerate(sections):
  rings.append([V((w*rounded(cos(a),.89),y,z-h*rounded(sin(a),.91)+back*max(0,-sin(a))))
              for a in angles(n)])
 skin('Paint',rings)
 for j,(y,z,w,h) in enumerate(sections[:-1]):
  for a in range(n):
   up=-sin((a+.5)*2*pi/n)
   inset=-.23+.46*math.exp(-((y+.14)/.101)**2)
   k='Leather' if up<inset else 'Paint'
   if j<4:k='Leather' if up<.47 else 'Paint'
   elif abs(up-inset)<.12:k='Trim'
   elif up>.39 and up<.58 and j>7:k='Flash'
   colors[j*n+a]=k
 # Raised spine protector, shoulder shells, inner stretch panels, neck seal.
 hull('Trim',[(-.354,1.044,.066,.029),(-.303,1.092,.095,.044),(-.245,1.138,.108,.056),
  (-.181,1.179+back,.119,.059),(-.103,1.22+back,.122,.061),(-.035,1.244+back,.102,.056),
  (.041,1.252+back,.084,.043),(.092,1.253,.053,.019)])
 hull('Leather',[(.102,1.193,.081,.061),(.159,1.206,.113,.09),(.218,1.23,.102,.083),(.278,1.24,.081,.067)])
 for s in (-1,1):
  hull('Paint',[(-.032,1.125,.028,.052,.154),(.032,1.133,.06,.093,.181),
   (.104,1.144,.09,.098,.178),(.154,1.15,.077,.081,.167),(.193,1.146,.038,.047,.142)],s)
  hull('Carbon',[(-.007,1.165,.028,.02,.195),(.046,1.181,.065,.046,.202),
   (.103,1.187,.069,.061,.203),(.147,1.192,.048,.041,.197),(.176,1.189,.028,.019,.182)],s)
  hull('Flash',[(.008,1.18,.023,.021,.206),(.062,1.203,.059,.034,.212),
    (.105,1.206,.059,.044,.211),(.156,1.199,.035,.021,.193)],s)
  if lod<2:
   for j in range(7):
    y=-.258+j*.021
    x=s*(waist+.003+abs(y+.17)*.12)
    z=1.044+.49*(y+.17)
    tube('Leather',(x*.91,y-.016,z-.043),(x,y,z+.03),.008,.005,n=7)
   for j in range(3):
    tube('Carbon',(s*.23,.051+j*.024,1.233),(s*.261,.061+j*.024,1.212),.004,n=6)
   # Double piping and articulated panels at the waist.
   for r in range(2):
    line=[V((s*(w*.79+r*.006),y,z+.622*h+back*.56)) for y,z,w,h in sections[3:12]]
    for a,b in zip(line,line[1:]):tube('Flash' if r==0 else 'Trim',a,b,.003,n=6)
   for j in range(5):
    y=-.418+.014*j
    z=1.043+.0076*j+back
    tube('Leather',(s*.035,y,z),(s*.137,y,z-.027),.008,n=8)
 end()

def helmet(fit):
 begin('Helmet'+str(fit),(0,.29,1.264))
 width=(.151,.147,.153)[fit]
 chin=(.469,.486,.46)[fit]
 crown=(1.433,1.441,1.425)[fit]
 # Narrow at the jaw, oval at the temples. The shield wraps around the
 # temples and sits on its own gasket rather than a solid front bubble.
 loft('Paint',[(1.123,.254,chin-.024,.09),(1.138,.206,chin,.126),
  (1.161,.173,chin+.004,.135),(1.194,.146,chin-.003,.14),
  (1.219,.126,.453,width-.003),(1.262,.113,.448,width),
  (1.312,.116,.44,width),(1.345,.128,.421,width-.007),
  (1.378,.15,.396,width-.023),(crown-.024,.179,.371,.097),
  (crown-.007,.218,.334,.059),(crown,.256,.317,.019)],.91)
 loft('Carbon',[(1.116,.239,chin-.019,.087),(1.124,.202,chin+.001,.119),(1.137,.202,chin-.004,.127)],.67)
 for material,pad,gap in [('Carbon',.004,0),('Visor',.008,.007)]:
  shells=[]
  for u in (0,.055,.34,.67,.95,1):
   q=[]
   for j in range(seg+1):
    a=1.52-3.04*j/seg
    h=(.052-.029*abs(sin(a))**4)-gap
    z=1.265+(2*u-1)*h+.014*sin(a)**2
    x=(width+pad+.003*sin(u*pi))*sin(a)
    y=.293+(.169+pad-.015*u+.007*sin(u*pi))*cos(a)
    q.append(V((x,y,z)))
   shells.append(q+[p-V((p.x*.009,.002,0)) for p in reversed(q)])
  skin(material,shells)
 # Clear upper spoiler, chin intake, visor hardware and intake scoops.
 hull('Carbon',[(.074+fit*.009,1.318,.086,.005),(.113,1.33,.108,.012),(.185,1.359,.118,.008)])
 hull('Flash',[(.075+fit*.009,1.325,.085,.003),(.14,1.343,.114,.004)])
 hull('Carbon',[(chin-.009,1.174,.047,.017),(chin+.009,1.174,.035,.014)])
 for s in (-1,1):
  tube('Carbon',(s*(width-.008),.31,1.272),(s*(width+.013),.31,1.272),.024)
  if lod<2:
   tube('Titanium',(s*(width+.013),.31,1.272),(s*(width+.016),.31,1.272),.011,n=10)
   tube('Rubber',(s*(width+.016),.31,1.272),(s*(width+.018),.31,1.272),.006,n=6)
   hull('Carbon',[(.242,crown-.011,.009,.006,.05),(.299,crown-.009,.017,.007,.062),
    (.367,1.384,.016,.01,.068),(.385,1.375,.012,.005,.067)],s)
   hull('Trim',[(.174,1.229,.009,.005,.11),(.246,1.208,.013,.011,.144),
      (.315,1.19,.008,.009,.138),(.414,1.163,.006,.004,.094)],s)
   for j in range(3):
    x=s*(.005+j*.009)
    tube('Titanium',(x,chin+.01,1.168),(x,chin+.01,1.181),.0014,n=5)
 end()

# Export unassembled, independently pivoted parts so GLTFLoader can share
# one copy of each mesh between the different teams using the same design.
for lod in (2,1,0):
 seg=(28,14,7)[lod]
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
   for f in angles(5):
    cs,sn=cos(f),sin(f)
    def radial(r,offset=0):
     return V((0,y+r*cs-offset*sn,.32+r*sn+offset*cs))
    tube('Carbon',radial(.026),radial(.112,.007),.023,.014,7)
    for branch in (-1,1):
     tube('Carbon',radial(.089,.006),radial(.211,branch*.045),.016,.009,7)
     if not lod:
      tube('Titanium',radial(.048)+V((.012*branch,0,0)),radial(.128)+V((.061*branch,0,0)),.011,.008,6)
  else:
   for f in angles(5):tube('Carbon',(0,y,.32),(0,y+.213*cos(f),.32+.213*sin(f)),.017,.012,5)
  end()
 begin('Frame')
 hull('Carbon',[(-.52,.62,.053,.04),(-.32,.53,.13,.16),(-.08,.46,.19,.25),(.26,.51,.197,.26),(.49,.64,.128,.16)])
 hull('Leather',[(-.49,.829,.139,.032),(-.365,.798,.158,.037),(-.106,.788,.14,.026)])
 hull('Paint',[(-.18,.789,.114,.034),(-.055,.851,.18,.109),(.102,.884,.209,.144),(.25,.9,.188,.113),(.387,.874,.123,.061)])
 for s in [-1,1]:
  # Box-section swingarm, pivot bosses, heel guards, axle adjusters.
  hull('Carbon',[(-.797,.324,.012,.02,.131),(-.744,.325,.025,.048,.134),
    (-.634,.332,.031,.064,.136),(-.424,.39,.038,.079,.139),
    (-.238,.44,.038,.064,.147),(-.146,.453,.019,.042,.153)],s)
  tube('Titanium',(s*.137,-.187,.449),(s*.178,-.187,.449),.043,n=12)
  tube('Carbon',(s*.178,-.187,.449),(s*.182,-.187,.449),.028,n=12)
  if lod<2:
   hull('Titanium',[(-.77,.326,.003,.022,.158),(-.75,.327,.005,.033,.162),
    (-.668,.344,.006,.035,.167),(-.592,.359,.003,.018,.167)],s)
   tube('Rubber',(s*.166,-.72,.32),(s*.175,-.72,.32),.025,n=14)
   tube('Titanium',(s*.173,-.72,.32),(s*.187,-.72,.32),.018,n=6)
   hull('Carbon',[(-.456,.523,.004,.014,.194),(-.387,.502,.006,.068,.187),
    (-.306,.468,.008,.062,.18),(-.273,.451,.004,.025,.173)],s)
   for j in range(3):tube('Titanium',(s*.185,-.332-j*.028,.484+j*.018),(s*.196,-.332-j*.028,.484+j*.018),.007,n=8)
   tube('Carbon',(s*.192,.399,.836),(s*.239,.417,.908),.014,n=10)
   tube('Titanium',(s*.191,.406,.95),(s*.192,.407,.976),.022,n=14)
   tube('Carbon',(s*.192,.407,.976),(s*.192,.407,.982),.023,n=14)
   tube('Rubber',(s*.192,.4,.94),(s*.122,.393,.893),.005,n=6)
   hull('Carbon',[(-.72,.639,.044,.005,.051),(-.63,.65,.064,.014,.053),
    (-.503,.61,.062,.028,.057),(-.425,.552,.043,.017,.068)],s)
  tube('Carbon',(s*.146,-.206,.472),(s*.151,.347,.808),.061,.072,8)
  tube('Titanium',(s*.158,-.26,.413),(s*.249,-.26,.413),.021)
  tube('Carbon',(s*.08,.433,.927),(s*.301,.347,.885),.022)
  tube('Ohlins',(s*.094,.629,.584),(s*.094,.452,.952),.035)
  tube("Carbon",(s*.136,-.667,.827),(s*.142,-.107,.604),.029,.039)
  tube("Titanium",(s*.132,-.377,.744),(s*.14,-.132,.472),.018)
  tube("Ohlins",(s*.051,-.367,.575),(s*.052,-.207,.732),.037)
  tube("Carbon",(s*.121,.3,.823),(s*.069,.428,.882),.034)
  oval("Carbon",s*.292,.348,.883,.025,.026,.023)
  if lod<2:
   for j in range(7):
    oval("Ohlins",s*.052,-.367+j*.022,.575+j*.022,.049,.026,.02)
  if lod<2:
   tube('Carbon',(s*.3,.344,.893),(s*.327,.446,.924),.011,n=8)
   tube('Titanium',(s*.171,.398,.921),(s*.293,.407,.913),.008,n=8)
   tube('Titanium',(s*.092,.358,.88),(s*.083,.435,1.011),.009,n=8)
   if lod==0:
    for j in range(13):
     tube('Rubber',(s*(.189+j*.008),.359-j*.001,.89),(s*(.193+j*.008),.359-j*.001,.89),.024,n=9)
    for j in range(22):
     tube('Titanium',(s*.121,.403,.368+j*.012),(s*.02,.403,.368+j*.012),.003,n=5)
    if s==1:
     for j in range(8):
      tube('Heat',(s*.226,-.435-j*.032,.37+j*.0188),(s*.226,-.441-j*.032,.374+j*.0188),.071-j*.001,n=14)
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
 for style in range(5):fairing(style)
 for fit in range(3):
  leathers(fit)
  helmet(fit)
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
  hull('Leather',[(.283,.891,.029,.036,s*hand.x),(.315,.89,.053,.046,s*hand.x),(.362,.894,.057,.046,s*hand.x),(.396,.892,.053,.028,s*hand.x)],s)
  oval('Paint',hand.x,hand.y-.008,hand.z+.032,.061,.061,.035)
  if lod<2:
   for j in range(4):
    x=hand.x+s*(j*.022-.033)
    tube('Leather',(x,.369,.918),(x,.399,.894),.012,.011,n=8)
    tube('Trim',(x,.399,.894),(x,.393,.864),.011,.009,n=8)
    tube('Leather',(x,.393,.864),(x,.373,.858),.01,.008,n=8)
    oval('Carbon',x,.355,.945,.012,.02,.012)
   tube('Leather',(hand.x-s*.042,.322,.889),(hand.x-s*.062,.362,.873),.018,.014,n=9)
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
 bpy.ops.export_scene.gltf(filepath=os.path.abspath('public/models/moto%d.glb'%lod),export_format='GLB',export_materials='EXPORT',export_yup=True)

# Generate the editable master only after exporting the clean game assets.
from pathlib import Path
import sys
sys.path.insert(0,str(Path(__file__).parent))
from paddock import save_paddock
save_paddock(M,mat)
