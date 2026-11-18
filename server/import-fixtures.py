import io,zipfile,json,base64
from pypdf import PdfWriter
from pypdf.generic import DictionaryObject,NameObject,DecodedStreamObject

def pdf(text=None,password=None):
 w=PdfWriter();p=w.add_blank_page(600,800)
 if text:
  font=DictionaryObject({NameObject('/Type'):NameObject('/Font'),NameObject('/Subtype'):NameObject('/Type1'),NameObject('/BaseFont'):NameObject('/Helvetica')})
  p[NameObject('/Resources')]=DictionaryObject({NameObject('/Font'):DictionaryObject({NameObject('/F1'):w._add_object(font)})})
  stream=DecodedStreamObject();stream.set_data(('BT /F1 12 Tf 40 740 Td ('+text+') Tj ET').encode());p[NameObject('/Contents')]=w._add_object(stream)
 if password:w.encrypt(password)
 b=io.BytesIO();w.write(b);return base64.b64encode(b.getvalue()).decode()
xml='''<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr><w:r><w:t>Water cycle</w:t></w:r></w:p><w:p><w:r><w:t>Water evaporates and forms clouds.</w:t></w:r></w:p><w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr><w:r><w:t>Try an experiment</w:t></w:r></w:p><w:p><w:r><w:t>Observe a cup of water for a day.</w:t></w:r></w:p></w:body></w:document>'''
b=io.BytesIO()
with zipfile.ZipFile(b,'w',zipfile.ZIP_DEFLATED) as z:z.writestr('word/document.xml',xml)
print(json.dumps({'docx':base64.b64encode(b.getvalue()).decode(),'pdf':pdf('The water cycle: evaporation and condensation.'),'blank':pdf(),'encrypted':pdf('Private','pass')}))
