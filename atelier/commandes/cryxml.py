import struct,sys
def lire(path):
    d=open(path,'rb').read()
    assert d[:8]==b'CryXmlB\0'
    (flen,npos,ncount,apos,acount,cpos,ccount,spos,ssize)=struct.unpack_from('<9I',d,8)
    def s(o):
        e=d.index(b'\0',spos+o); return d[spos+o:e].decode('utf-8','replace')
    nodes=[]
    for i in range(ncount):
        tag,content,na,nc,parent,fa,fc,_=struct.unpack_from('<IIHHiiii',d,npos+i*28)
        attrs={}
        for k in range(na):
            ko,vo=struct.unpack_from('<II',d,apos+(fa+k)*8); attrs[s(ko)]=s(vo)
        nodes.append({'tag':s(tag),'attrs':attrs,'parent':parent,'enfants':[]})
    for i,n in enumerate(nodes):
        if n['parent']>=0: nodes[n['parent']]['enfants'].append(i)
    return nodes
if __name__=='__main__':
    n=lire(sys.argv[1])
    print(len(n), n[0]['tag'], n[0]['attrs'])
    for x in n[1:12]: print(x['tag'],x['attrs'])
