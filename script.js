/* Ajuste automático do offset do cabeçalho da tabela */
function fixStickyTop() {
  const h = document.querySelector('header').offsetHeight;
  document.documentElement.style.setProperty('--thead-top', (h + 20) + 'px');
}
window.addEventListener('load', fixStickyTop);
window.addEventListener('resize', fixStickyTop);

let state = { chNFe:null, emit:null, dest:null, dataEmi:null, itens:[], _doc:null, _xmlText:'' };

function evtDragOver(e){ e.preventDefault(); document.getElementById('dropzone').classList.add('drag'); }
function evtDragLeave(){ document.getElementById('dropzone').classList.remove('drag'); }
function evtDrop(e){ e.preventDefault(); document.getElementById('dropzone').classList.remove('drag'); const f=e.dataTransfer.files[0]; if(f) loadXMLFile(f); }
document.getElementById('file').addEventListener('change', e=>{ const f=e.target.files[0]; if(f) loadXMLFile(f); });

function detectEncodingFromProlog(bytes){
  const ascii = new TextDecoder('ascii').decode(bytes.slice(0,200));
  const m = ascii.match(/encoding\\s*=\\s*["']([\\w\\-]+)["']/i);
  return m ? m[1].toLowerCase() : 'utf-8';
}
async function loadXMLFile(file){
  try{
    const ab = await file.arrayBuffer();
    let enc = detectEncodingFromProlog(new Uint8Array(ab));
    if(!['utf-8','utf8','iso-8859-1','windows-1252'].includes(enc)) enc='utf-8';
    let dec; try{ dec = new TextDecoder(enc); }catch{ dec = new TextDecoder('utf-8'); }
    const xmlText = dec.decode(ab);
    parseXML(xmlText);
  }catch(err){ alert('Erro ao ler arquivo: '+err.message); }
}

function parseXML(xml){
  const parser = new DOMParser();
  const doc = parser.parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')){ alert('Não foi possível ler o XML da NF-e.'); return; }
  state._doc = doc; state._xmlText = xml;
  let ch=null;
  const infNFe = doc.getElementsByTagName('infNFe')[0];
  if(infNFe && infNFe.getAttribute('Id')) ch = infNFe.getAttribute('Id').replace(/^NFe/i,'');
  if(!ch){ const chEl = doc.getElementsByTagName('chNFe')[0]; if(chEl) ch = chEl.textContent.trim(); }
  state.chNFe = ch || '';

  const emit = doc.getElementsByTagName('emit')[0];

  const dest = doc.getElementsByTagName('dest')[0];
  if(dest){ 
      const cnpjEl = dest.getElementsByTagName('CNPJ')[0];
      if(cnpjEl) document.getElementById('cnpjDest').value = cnpjEl.textContent.replace(/\D/g,'');
  }

  const chave = state.chNFe;
  console.log(chave)
  if(chave){ 
    document.getElementById('chave').value = chave.replace(/\D/g,'');
  }


  const ide  = doc.getElementsByTagName('ide')[0];
  state.emit = emit ? textOf(emit,'xNome') : '';
  state.dest = dest ? textOf(dest,'xNome') : '';
  const dhEmi = ide ? (textOf(ide,'dhEmi') || textOf(ide,'dEmi')) : '';
  state.dataEmi = formatDateBR(dhEmi);

  const dets = Array.from(doc.getElementsByTagName('det'));
  state.itens = dets.map(det=>{
    const nItem = det.getAttribute('nItem') || '';
    const prod = det.getElementsByTagName('prod')[0];
    const cProd = prod ? textOf(prod,'cProd') : '';
    const xProd = prod ? textOf(prod,'xProd') : '';
    const uCom  = prod ? textOf(prod,'uCom') : '';
    const qCom  = toNumber(prod ? textOf(prod,'qCom') : '0');
    const vUnComNF = toNumber(prod ? textOf(prod,'vUnCom') : '0');
    const vProdNF  = toNumber(prod ? textOf(prod,'vProd') : '0');
    const custoUnit = vUnComNF; // default
    return {nItem,cProd,xProd,uCom,qCom,vUnComNF,vProdNF,custoUnit};
  });

  renderMeta(); renderTable();
}

function textOf(scope,tag){ const el=scope.getElementsByTagName(tag)[0]; return el ? (el.textContent||'').trim() : ''; }
function toNumber(str){ if (str == null) return 0; const s=String(str).replace(/\\s+/g,'').replace(',','.'); const n=Number(s); return isFinite(n)?n:0; }
function formatBRL(n){ try{ return new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL',maximumFractionDigits:10}).format(n||0); }catch{ return (n||0).toFixed(2); } }
function formatQty(n){ try{ return new Intl.NumberFormat('pt-BR',{maximumFractionDigits:10}).format(n||0); }catch{ return String(n||0); } }
function formatDateBR(d){ if(!d) return ''; const only=d.slice(0,10); const [y,m,da]=only.split('-'); return (y&&m&&da)?`${da}/${m}/${y}`:d; }

function renderMeta(){
  const meta = document.getElementById('meta');
  const parts = [];
  if (state.emit)  parts.push(`<div><span>Emitente:</span><br><b>${state.emit}</b></div>`);
  if (state.dest)  parts.push(`<div><span>Destinatário:</span><br><b>${state.dest}</b></div>`);
  if (state.dataEmi) parts.push(`<div><span>Emissão:</span><br><b>${state.dataEmi}</b></div>`);
  meta.innerHTML = parts.join('');
  meta.classList.remove('hidden');
  document.getElementById('toolbar').classList.remove('hidden');
  document.getElementById('tableWrap').classList.remove('hidden');
}

function renderTable(){
  const tbody = document.getElementById('tbody'); tbody.innerHTML='';
  state.itens.forEach((it, idx)=>{
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td>${it.nItem || (idx+1)}</td>
      <td>${it.cProd}</td>
      <td>${it.xProd}</td>
      <td class="ucom"><input type="text" value="${(it.uCom||'').toUpperCase()}" data-idx="${idx}" class="ucom-input" maxlength="8"></td>
      <td>${formatQty(it.qCom)}</td>
      <td>${formatBRL(it.vUnComNF)}</td>
      <td>${formatBRL(it.vProdNF)}</td>
      <td><input type="text" inputmode="decimal" value="${numToInput(it.custoUnit)}" data-idx="${idx}" class="cost"></td>
      <td class="cTotal">${formatBRL(it.qCom * it.custoUnit)}</td>`;
    tbody.appendChild(tr);
  });
  tbody.querySelectorAll('input.cost').forEach(inp=> inp.addEventListener('input', onCostChange));
  tbody.querySelectorAll('input.ucom-input').forEach(inp=> inp.addEventListener('input', onUComChange));
  updateSum();
}

function numToInput(n){ return (n ?? 0).toString().replace('.', ','); }
function onCostChange(e){
  const idx = Number(e.target.dataset.idx);
  const n = toNumber(e.target.value);
  state.itens[idx].custoUnit = n;
  const tr = e.target.closest('tr');
  if (Math.abs(n - state.itens[idx].vUnComNF) > 1e-9) tr.classList.add('changed'); else tr.classList.remove('changed');
  tr.querySelector('.cTotal').textContent = formatBRL((state.itens[idx].qCom||0) * n);
  updateSum();
}
function onUComChange(e){
  const idx = Number(e.target.dataset.idx);
  const val = (e.target.value || '').toUpperCase();
  state.itens[idx].uCom = val;
  e.target.value = val; // força maiúsculo
}

function updateSum(){ 
  const total = state.itens.reduce((a,it)=> a + (it.qCom||0)*(it.custoUnit||0), 0); 
  document.getElementById('sum').textContent = 'Soma dos custos: ' + formatBRL(total); }

function exportAlteredNFeXML(){
  if(!state._doc){ alert('Abra um XML da NF-e primeiro.'); 
    return; }
  const ok = confirm('Isto gera uma CÓPIA do XML da NF-e com uCom/vUnCom/vProd alterados para os valores informados. O arquivo NÃO É VÁLIDO FISCALMENTE. Deseja continuar?');
  if(!ok) return;
  const doc = state._doc.cloneNode(true);


  const dest = doc.getElementsByTagName('dest')[0];
  if(dest){
    const cnpjInput = document.getElementById('cnpjDest').value.replace(/\D/g,'');
    if(cnpjInput.length>0){
      let el = dest.getElementsByTagName('CNPJ')[0];
      if(!el){ el = doc.createElement('CNPJ'); dest.insertBefore(el, dest.firstChild); }
      el.textContent = cnpjInput;
    }
  }

  const chaveInput = document.getElementById('chave').value.replace(/\D/g, '');

  // pega o nó <infNFe>
  const infNFe = doc.getElementsByTagName('infNFe')[0];
  if (infNFe && chaveInput) {
    infNFe.setAttribute('Id', 'NFe' + chaveInput);
  }


  const byNItem = new Map(state.itens.map(it=>[String(it.nItem||''),it]));

  Array.from(doc.getElementsByTagName('det')).forEach(det=>{
    const nItem = String(det.getAttribute('nItem') || '');
    const it = byNItem.get(nItem);
    if(!it) return;
    const prod = det.getElementsByTagName('prod')[0];
    if(!prod) return;
    setOrCreate(prod,'uCom',  it.uCom || 'UN');
    setOrCreate(prod,'vUnCom', formatXMLNumber(it.custoUnit, 2));
    setOrCreate(prod,'vProd',  formatXMLNumber((it.qCom||0)*(it.custoUnit||0), 2));
  });

  const xmlDecl = state._xmlText.startsWith('<?xml') ? '' : '<?xml version="1.0" encoding="UTF-8"?>\n';
  const xml = new XMLSerializer().serializeToString(doc);
  downloadFile(xmlDecl + xml, fileNameBase() + '_ALTERADA_sem_assinatura.xml','application/xml;charset=utf-8');
}

function setOrCreate(parent, tag, value){
  let el = parent.getElementsByTagName(tag)[0];
  if(!el){ el = parent.ownerDocument.createElement(tag); parent.appendChild(el); }
  el.textContent = value;
}
function formatXMLNumber(n, decimals){ const v = Number(n||0); return v.toFixed(decimals).replace(',','.'); }
function fileNameBase(){ return state.chNFe ? ('NFe_' + state.chNFe) : 'NFe_custos'; }
function downloadFile(content, filename, mime){
  const blob = new Blob([content], {type: mime || 'application/octet-stream'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href=url; a.download=filename; document.body.appendChild(a); a.click();
  setTimeout(()=>{ URL.revokeObjectURL(url); a.remove(); },0);
}
function limparTudo(){
  state = { chNFe:null, emit:null, dest:null, dataEmi:null, itens:[], _doc:null, _xmlText:'' };
  document.getElementById('meta').classList.add('hidden');
  document.getElementById('toolbar').classList.add('hidden');
  document.getElementById('tableWrap').classList.add('hidden');
  document.getElementById('tbody').innerHTML = '';
  document.getElementById('sum').textContent = '';
  document.getElementById('file').value = '';
}