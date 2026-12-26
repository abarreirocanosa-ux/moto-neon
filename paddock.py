"""Blender-only assembly of the editable MOTO NEON paddock."""
import bpy, os, math
from mathutils import Vector as V

def save_paddock(M,mat):
 # Editable collection per entry. Mesh datablocks are linked so an edit to
 # a given fairing or suit applies consistently across matching bikes.
 import json,subprocess
 from pathlib import Path
 result=subprocess.check_output(['node','--input-type=module','-e',
  "import {profiles,makers} from './season.ts'; console.log(JSON.stringify({profiles,makers}))"])
 data=json.loads(result.decode('utf-8-sig'))
 riders=data['profiles']
 brands=data['makers']
 scene=bpy.context.scene
 parts=list(scene.objects)
 assert len(riders)==22
 for o in parts:
  for c in list(o.users_collection):c.objects.unlink(o)
 def parent(name,c,loc=(0,0,0)):
  root=bpy.data.objects.new(name,None)
  root.empty_display_size=.1
  root.location=loc
  c.objects.link(root)
  return root
 def material(key,color,detail):
  vals=[((color>>j)&255)/255 for j in (16,8,0)]
  rgb=tuple(((v+.055)/1.055)**2.4 if v>.04045 else v/12.92 for v in vals)
  mat(key,rgb,.24 if detail else .03,.245 if detail else .56)
  return M[key]
 def marking(text,obj,loc,rx,scale,material,rz=0,width=None):
  textdata=bpy.data.curves.new('Race lettering','FONT')
  textdata.body=text
  textdata.align_x='CENTER'
  textdata.align_y='CENTER'
  textdata.size=scale
  textdata.shear=.17
  textdata.extrude=.0005
  item=bpy.data.objects.new('Mark '+text,textdata)
  obj.users_collection[0].objects.link(item)
  item.parent=obj
  item.location=loc
  item.rotation_euler=(rx,0,rz)
  if width:
   bpy.context.view_layer.update()
   item.scale.x=width/max(item.dimensions.x,.001)
  textdata.materials.append(material)
 # Use one of each marque in the front row.
 lead=[next(p for p in riders if p['brand']==i) for i in range(5)]
 riders=lead+[p for p in riders if p not in lead]
 for j,p in enumerate(riders):
  i=p['brand']
  fit=(p['id']+i)%3
  helmet_style=int(p['number'])%3
  label='%02d | %s | #%s'%(j+1,brands[i]['model'],p['number'])
  c=bpy.data.collections.new(label)
  scene.collection.children.link(c)
  pair=parent(label,c,(((j-1)%5-2)*1.75,6+((j-1)//5)*3.2,0) if j else (0,0,0))
  pair['Team']=p['team']
  pair['Number']=p['number']
  bike=parent('Motorcycle '+str(p['number']),c)
  rider=parent('Pilot '+str(p['number']),c)
  rider.parent=bike.parent=pair
  sets={}
  for o in parts:
   key=o.name
   if any(key.startswith(group) and key!=group+str(selected) for group,selected in
          [('Body',i),('Rider',fit),('Helmet',helmet_style)]):continue
   vehicle=key in ('Frame','Fork','Front','Rear') or key.startswith('Body')
   instance=o.copy()
   instance.parent=bike if vehicle else rider
   instance.name=key+' #'+str(p['number'])
   c.objects.link(instance)
   for slot in instance.material_slots:
    base=slot.material.name
    if base not in ['Paint','Trim','Flash','Plate']:continue
    index=(base,vehicle)
    if index not in sets:
     color=p['paint' if base=='Plate' else base.lower()]
     sets[index]=material(label+(' Bike ' if vehicle else ' Suit ')+base,color,vehicle)
    slot.link='OBJECT'
    slot.material=sets[index]
  marking(p['number'],rider,(0,-.196,1.237+(.0,.009,.014)[fit]),.53,.098,M['Flash'])
  nose=(.937,.884,.954,.921,.917)[i]
  height=(.85,.814,.869,.821,.86)[i]
  marking(p['number'],bike,(0,nose-.114,height+.118),.35,.126,M['Flash'],math.pi)
  beam=(.249,.258,.234,.246,.239)[i]
  ink=M['Flash'] if p['paint']<0xe0e0e0 or (p['paint']&255)<182 else M['Carbon']
  for s in (-1,1):
   marking(brands[i]['name'].upper(),bike,(s*max(.225,beam+.002),.181,.491),math.pi/2,.055,ink,s*math.pi/2,.228)
  if not j:focus=pair
 for ob in parts:bpy.data.objects.remove(ob)
 # Keep the lineup behind the camera so the first collection can be
 # inspected from both sides in a separate studio.
 bpy.ops.mesh.primitive_plane_add(size=70,location=(0,0,-.001))
 floor=bpy.context.object
 floor.name='Studio floor'
 mat('Graphite',(.028,.036,.056),.18,.38)
 floor.data.materials.append(M['Graphite'])
 # A camera and softboxes for an editable product view.
 def look(obj,at):
  obj.rotation_euler=(V(at)-obj.location).to_track_quat('-Z','Y').to_euler()
 cam=bpy.data.cameras.new('Studio 55mm')
 camera=bpy.data.objects.new('Studio',cam)
 scene.collection.objects.link(camera)
 camera.location=(-3.65,2.86,2.06)
 cam.lens=55
 look(camera,(0,0,.68))
 scene.camera=camera
 for j,xyz in enumerate([(-2,2,4),(1,-1,3),(-1,-3,1.8)]):
  light=bpy.data.lights.new('Softbox','AREA')
  light.energy=(480,380,230)[j]
  light.shape='DISK'
  light.size=3
  lamp=bpy.data.objects.new('Softbox',light)
  scene.collection.objects.link(lamp)
  lamp.location=xyz
  look(lamp,(0,0,.8))
 scene.world=bpy.data.worlds.new('Studio')
 scene.world.color=(.055,.066,.094)
 for area in bpy.context.screen.areas if bpy.context.screen else []:
  if area.type=='VIEW_3D':
   view=area.spaces.active
   view.shading.color_type='MATERIAL'
   view.overlay.show_overlays=False
   view.region_3d.view_distance=3.45
   view.region_3d.view_location=(0,0,.75)
   view.region_3d.view_rotation=camera.rotation_euler.to_quaternion()
 bpy.context.view_layer.update()
 focus.select_set(True)
 bpy.context.view_layer.objects.active=focus
 bpy.context.preferences.filepaths.save_version=0
 Path('blender').mkdir(exist_ok=True)
 bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath('blender/MotoNeon.blend'),compress=True)
