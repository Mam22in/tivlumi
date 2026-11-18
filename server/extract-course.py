"""Bounded, offline extraction. Document content is parsed as data, never executed."""
import sys,json,base64,io,zipfile,re,posixpath,xml.etree.ElementTree as ET

MAX_TEXT=200000
NS={'w':'http://schemas.openxmlformats.org/wordprocessingml/2006/main'}
W='{'+NS['w']+'}'
IMAGE_NS={'a':'http://schemas.openxmlformats.org/drawingml/2006/main','r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships','wp':'http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing'}

def paragraph_text(p):
 out=[];props=p.find('w:pPr',NS)
 if props is not None and props.find('w:pageBreakBefore',NS) is not None:out.append('\n\n[Page break]\n\n')
 for e in p.iter():
  if e.tag==W+'t':out.append(e.text or '')
  elif e.tag==W+'tab':out.append('\t')
  elif e.tag==W+'br':out.append('\n\n[Page break]\n\n' if e.get(W+'type','textWrapping')=='page' else '\n')
  elif e.tag==W+'lastRenderedPageBreak':out.append('\n\n[Page break]\n\n')
 return re.sub(r'(?:\n\n\[Page break\]\n\n)+','\n\n[Page break]\n\n',''.join(out)).strip()

def paragraph_style(p):
 props=p.find('w:pPr',NS);style=props.find('w:pStyle',NS) if props is not None else None
 return style.get(W+'val','') if style is not None else ''

def heading_level(p,style_names,style_levels,style_bases):
 props=p.find('w:pPr',NS)
 if props is not None:
  outline=props.find('w:outlineLvl',NS)
  if outline is not None:
   try:return int(outline.get(W+'val','9'))+1
   except ValueError:pass
 current=paragraph_style(p);seen=set()
 while current and current not in seen:
  seen.add(current)
  for value in (current,style_names.get(current,'')):
   match=re.search(r'heading\s*([1-9])',value,re.I)
   if match:return int(match.group(1))
   match=re.search(r'\btitle\s*([1-9])\b',value,re.I)
   if match:return int(match.group(1))
  if current in style_levels:return style_levels[current]
  current=style_bases.get(current,'')
 return None

def table_text(table):
 rows=[]
 for row in table.findall('w:tr',NS):
  cells=[]
  for cell in row.findall('w:tc',NS):
   values=[paragraph_text(p) for p in cell.findall('w:p',NS)]
   cells.append(' / '.join(v for v in values if v))
  if any(cells):rows.append(' | '.join(cells))
 return '\n'.join(rows)

def read_docx(raw):
 parts=[];warnings=[];images=[]
 with zipfile.ZipFile(io.BytesIO(raw)) as z:
  infos=z.infolist()
  if len(infos)>2000 or sum(i.file_size for i in infos)>25*1024*1024:raise ValueError('The expanded Word document is too large.')
  if any(i.flag_bits&1 for i in infos):raise ValueError('Encrypted Word files are not supported.')
  xml=z.read('word/document.xml')
  if b'<!DOCTYPE' in xml.upper() or b'<!ENTITY' in xml.upper():raise ValueError('Unsupported XML declarations in document.')
  root=ET.fromstring(xml);body=root.find('w:body',NS)
  if body is None:raise ValueError('This Word document has no readable document body.')
  relationships={}
  if any(info.filename=='word/_rels/document.xml.rels' for info in infos):
   rel_root=ET.fromstring(z.read('word/_rels/document.xml.rels'))
   for relationship in rel_root:
    if relationship.get('Type','').endswith('/image'):
     relationships[relationship.get('Id','')]=relationship.get('Target','')
  parent={child:node for node in body.iter() for child in node};paragraphs=body.findall('.//w:p',NS)
  for paragraph_index,paragraph in enumerate(paragraphs):
   nearby=re.sub(r'\[Page break\]','',paragraph_text(paragraph)).strip(' .\t\r\n')
   for drawing in paragraph.findall('.//a:blip',IMAGE_NS):
    rel_id=drawing.get('{'+IMAGE_NS['r']+'}embed','');target=relationships.get(rel_id)
    if not target:continue
    media_path=posixpath.normpath(posixpath.join('word',target.replace('\\','/')))
    if media_path.startswith('../') or not media_path.startswith('word/media/') or media_path not in z.namelist():continue
    image=z.read(media_path)
    mime='image/jpeg' if image.startswith(b'\xff\xd8\xff') else 'image/png' if image.startswith(b'\x89PNG\r\n\x1a\n') else 'image/gif' if image.startswith((b'GIF87a',b'GIF89a')) else 'image/webp' if image.startswith(b'RIFF') and image[8:12]==b'WEBP' else None
    if not mime:continue
    if len(image)>1024*1024:raise ValueError('An embedded lesson picture is larger than 1 MB. Resize it in Word and try again.')
    if len(images)>=12:raise ValueError('A Word lesson can contain up to 12 pictures. Split the document and try again.')
    node=drawing
    while node is not None and node.tag not in (ET.QName(IMAGE_NS['wp'],'inline'),ET.QName(IMAGE_NS['wp'],'anchor')):node=parent.get(node)
    meta=node.find('wp:docPr',IMAGE_NS) if node is not None else None
    caption=(meta.get('title','').strip() or meta.get('descr','').strip()) if meta is not None else ''
    if not caption:caption=nearby
    if not caption:
     for distance in (1,2):
      before=paragraph_index-distance;after=paragraph_index+distance
      caption=(re.sub(r'\[Page break\]','',paragraph_text(paragraphs[before])).strip(' .\t\r\n') if before>=0 else '') or (re.sub(r'\[Page break\]','',paragraph_text(paragraphs[after])).strip(' .\t\r\n') if after<len(paragraphs) else '')
      if caption:break
    caption=caption.strip(' .\t\r\n') or ('Scratch lesson illustration '+str(len(images)+1))
    images.append({'name':posixpath.basename(media_path),'caption':caption[:240],'mime':mime,'data':base64.b64encode(image).decode('ascii')})
  title='Introduction';lines=[];has_tables=False;style_names={};style_levels={};style_bases={}
  if any(info.filename=='word/styles.xml' for info in infos):
   styles=ET.fromstring(z.read('word/styles.xml'))
   for style in styles.findall('w:style',NS):
    style_id=style.get(W+'styleId','');style_name=style.find('w:name',NS)
    if style_name is not None:style_names[style_id]=style_name.get(W+'val','')
    based=style.find('w:basedOn',NS)
    if based is not None:style_bases[style_id]=based.get(W+'val','')
    ppr=style.find('w:pPr',NS);outline=ppr.find('w:outlineLvl',NS) if ppr is not None else None
    if outline is not None:
     try:style_levels[style_id]=int(outline.get(W+'val','9'))+1
     except ValueError:pass
  for block in list(body):
   if block.tag==W+'p':
    text=paragraph_text(block)
    if not text:continue
    level=heading_level(block,style_names,style_levels,style_bases)
    if level is not None and level<=3:
     if lines:parts.append((title,'\n\n'.join(lines)));lines=[]
     title=text[:120]
    else:lines.append(text)
   elif block.tag==W+'tbl':
    has_tables=True;value=table_text(block)
    if value:lines.append(value)
  if lines:parts.append((title,'\n\n'.join(lines)))
  if has_tables:warnings.append('Tables are flattened in place and kept with their surrounding lesson. Review table reading order.')
  if any(i.filename.startswith('word/media/') for i in infos) and not images:warnings.append('This Word document contains images that Tivlumi could not display. Keep the source file for reference.')
 warnings.append('Word heading styles 1–3 and outline levels define lesson sections. Explicit page breaks are kept as markers; rendered pages can differ by device. Formatting, comments and tracked-change history are not preserved.')
 return parts,warnings,images

def split_section(text,limit=18000):
 chunks=[];remaining=text.strip()
 while len(remaining)>limit:
  cut=remaining.rfind('\n\n',0,limit)
  if cut<limit//2:cut=remaining.rfind(' ',0,limit)
  if cut<limit//2:cut=limit
  chunks.append(remaining[:cut]);remaining=remaining[cut:]
 if remaining.strip():chunks.append(remaining)
 return chunks

def natural_key(value):return [int(part) if part.isdigit() else part.casefold() for part in re.split(r'(\d+)',value)]

def safe_zip_name(name):
 name=name.replace('\\','/')
 if name.startswith('/') or re.match(r'^[A-Za-z]:',name) or any(p=='..' for p in name.split('/')):raise ValueError('The course ZIP contains an unsafe file path.')
 return name

def scratch_project(raw):
 try:
  with zipfile.ZipFile(io.BytesIO(raw)) as project:
   infos=project.infolist()
   if len(infos)>500 or sum(i.file_size for i in infos)>12*1024*1024:raise ValueError('A Scratch project expands beyond the allowed size.')
   info=project.getinfo('project.json')
   if info.file_size>2*1024*1024:raise ValueError('A Scratch project description is too large.')
   value=json.loads(project.read(info))
   if not isinstance(value,dict) or not isinstance(value.get('targets'),list):raise ValueError('A Scratch project is missing its project data.')
 except (zipfile.BadZipFile,KeyError,json.JSONDecodeError):raise ValueError('A .sb3 file is not a valid Scratch project archive.')

def read_course_zip(raw):
 warnings=[];groups={};source_files=[];total_text=0;total_attachments=0;total_images=0
 try:z=zipfile.ZipFile(io.BytesIO(raw))
 except zipfile.BadZipFile:raise ValueError('This is not a readable ZIP course package.')
 with z:
  infos=[i for i in z.infolist() if not i.is_dir()]
  if len(infos)>500:raise ValueError('The course ZIP contains too many files.')
  if sum(i.file_size for i in infos)>25*1024*1024:raise ValueError('The expanded course ZIP is too large.')
  if any(i.flag_bits&1 for i in infos):raise ValueError('Encrypted ZIP entries are not supported.')
  for info in infos:
   path=safe_zip_name(info.filename);ext=posixpath.splitext(path)[1].lower()
   if ext not in ('.docx','.sb3'):continue
   folder=posixpath.dirname(path) or posixpath.splitext(posixpath.basename(path))[0]
   group=groups.setdefault(folder,{'docs':[],'projects':[]})
   if ext=='.docx':group['docs'].append(info)
   else:group['projects'].append(info)
  lesson_folders=[folder for folder,value in groups.items() if value['docs']]
  if not lesson_folders:raise ValueError('No Word lesson documents were found in this ZIP. Add .docx files to lesson folders.')
  for folder in sorted(lesson_folders,key=natural_key):
   group=groups[folder];sections=[];lesson_images=[]
   for info in sorted(group['docs'],key=lambda i:natural_key(posixpath.basename(i.filename))):
    source_files.append(posixpath.basename(info.filename));parts,doc_warnings,images=read_docx(z.read(info));warnings.extend(doc_warnings)
    total_images+=sum(len(base64.b64decode(image['data'])) for image in images);lesson_images.extend(images)
    if total_images>5*1024*1024:raise ValueError('Lesson pictures exceed the 5 MB total image limit. Reduce their size in Word and try again.')
    sections.extend((heading,text) for heading,text in parts)
   content='\n\n'.join((heading+'\n\n'+text if heading.casefold()!='introduction' else text) for heading,text in sections).strip()
   if not content:raise ValueError('A lesson folder contains a Word file with no readable text.')
   attachments=[]
   for info in sorted(group['projects'],key=lambda i:natural_key(posixpath.basename(i.filename))):
    data=z.read(info)
    scratch_project(data)
    total_attachments+=len(data)
    if total_attachments>5*1024*1024:raise ValueError('Scratch project files exceed the 5 MB attachment limit.')
    asset_name=posixpath.basename(info.filename)
    attachments.append({'name':asset_name,'mime':'application/x.scratch.sb3','data':base64.b64encode(data).decode('ascii')})
    source_files.append(asset_name)
   if total_images+total_attachments>5*1024*1024:raise ValueError('Pictures and Scratch project files exceed the 5 MB total attachment limit.')
   chunks=split_section(content,limit=30000)
   for index,chunk in enumerate(chunks):
    total_text+=len(chunk)
    if total_text>MAX_TEXT:raise ValueError('The extracted text exceeds 200,000 characters. Split the course package.')
    title=posixpath.basename(folder)+(f' (part {index+1})' if index else '')
    lessons={'title':title[:120],'text':chunk}
    if attachments and index==0:lessons['attachments']=attachments
    if lesson_images and index==0:lessons['images']=lesson_images
    groups[folder].setdefault('lessons',[]).append(lessons)
  lessons=[lesson for folder in sorted(lesson_folders,key=natural_key) for lesson in groups[folder]['lessons']]
  if len(lessons)>50:raise ValueError('This document creates more than 50 lessons. Split the package.')
  other=[posixpath.basename(i.filename) for i in infos if posixpath.splitext(i.filename)[1].lower() not in ('.docx','.sb3')]
  if other:warnings.append('Some non-lesson files were skipped: '+', '.join(other[:10])+('.' if len(other)<=10 else ', and more.'))
  if any(groups[f]['projects'] for f in lesson_folders):warnings.append('Scratch .sb3 projects are attached to their matching lessons for download. Tivlumi does not execute or edit Scratch projects.')
  warnings.append('Each folder with a Word file becomes a lesson. Internal Word headings are kept as labels in the lesson text. Review extracted content and project attachments before publishing.')
 return lessons,warnings,source_files

def extract(req):
 raw=base64.b64decode(req['data'],validate=True);name=req['name'];warnings=[];package_files=[]
 if name.lower().endswith('.pdf'):
  from pypdf import PdfReader
  import pypdf.filters as filters
  filters.ZLIB_MAX_OUTPUT_LENGTH=8*1024*1024;filters.LZW_MAX_OUTPUT_LENGTH=8*1024*1024;filters.RUN_LENGTH_MAX_OUTPUT_LENGTH=8*1024*1024
  if not raw.startswith(b'%PDF-'):raise ValueError('This is not a PDF file.')
  reader=PdfReader(io.BytesIO(raw))
  if reader.is_encrypted:raise ValueError('Password-protected PDFs are not supported. Export an unlocked copy.')
  if len(reader.pages)>100:raise ValueError('Choose a PDF with at most 100 pages.')
  parts=[];empty=[];stream_bytes=0
  for i,page in enumerate(reader.pages):
   contents=page.get_contents()
   if contents:stream_bytes+=len(contents.get_data())
   if stream_bytes>25*1024*1024:raise ValueError('Expanded PDF contents are too large. Split or simplify the document.')
   text=(page.extract_text() or '').strip()
   if text:parts.append((f'Page {i+1}',text))
   else:empty.append(str(i+1))
   if sum(len(p[1]) for p in parts)>MAX_TEXT:raise ValueError('The extracted text exceeds 200,000 characters. Split the document.')
  if empty:warnings.append('No selectable text on PDF pages '+', '.join(empty)+'. These pages were not imported; scanned pages need OCR first.')
  warnings.append('Each PDF page becomes its own section to preserve page boundaries. Check reading order, equations, tables and repeated page headers before saving.')
  lessons=[]
  for title,text in parts:
   for n,content in enumerate(split_section(text)):
    lessons.append({'title':(title+(f' (part {n+1})' if n else ''))[:120],'text':content})
 elif name.lower().endswith('.docx'):
  parts,warnings,images=read_docx(raw);lessons=[]
  if sum(len(base64.b64decode(image['data'])) for image in images)>5*1024*1024:raise ValueError('Lesson pictures exceed the 5 MB total image limit. Resize them in Word and try again.')
  for title,text in parts:
   for n,content in enumerate(split_section(text)):
    lesson={'title':(title+(f' (part {n+1})' if n else ''))[:120],'text':content}
    if images and not lessons:lesson['images']=images
    lessons.append(lesson)
 elif name.lower().endswith('.zip'):
  lessons,warnings,package_files=read_course_zip(raw)
 else:raise ValueError('Choose a PDF, .docx, or a ZIP containing lesson folders with .docx files and optional .sb3 Scratch projects.')
 if not lessons:raise ValueError('No readable lesson text found. Scanned PDFs need OCR first; images cannot be converted into text in this importer.')
 if len(lessons)>50:raise ValueError('This document creates more than 50 lessons. Split it into smaller files.')
 result={'title':re.sub(r'\.(pdf|docx|zip)$','',name,flags=re.I)[:120],'lessons':lessons,'warnings':list(dict.fromkeys(warnings))}
 if package_files:result.update({'package':True,'packageFiles':package_files})
 return result

try:
 req=json.load(sys.stdin);print(json.dumps(extract(req),ensure_ascii=True))
except Exception as e:
 message='The local PDF reader is unavailable. Install server/requirements-import.txt for the configured Python interpreter.' if isinstance(e,ImportError) else str(e) if isinstance(e,ValueError) else 'Could not read this document. Re-export it as a text PDF or .docx and try again.'
 print(json.dumps({'error':message}));sys.exit(1)
