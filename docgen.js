'use strict';

/* =========================================================================
   CLIO - Gerador de arquivos .docx e .xlsx reais, 100% no navegador.
   Implementa um empacotador ZIP (método "stored", sem compressão) e a
   estrutura mínima de OOXML (Word e Excel) sem nenhuma biblioteca externa,
   CDN ou serviço de terceiros. Também cuida do compartilhamento/download.
   ========================================================================= */

/* ---------------------------------------------------------------------
   1. CRC32 (necessário para o formato ZIP)
   --------------------------------------------------------------------- */
const TABELA_CRC32 = (() => {
  const tabela = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    tabela[n] = c >>> 0;
  }
  return tabela;
})();

function calcularCrc32(bytes) {
  let crc = 0xFFFFFFFF;
  for (let i = 0; i < bytes.length; i++) {
    crc = TABELA_CRC32[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
  }
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

/* ---------------------------------------------------------------------
   2. EMPACOTADOR ZIP MÍNIMO (método "stored" = sem compressão)
   --------------------------------------------------------------------- */
class EmpacotadorZip {
  constructor() {
    this.blocos = [];
    this.registrosCentrais = [];
    this.deslocamento = 0;
  }

  _adicionarBloco(uint8) {
    this.blocos.push(uint8);
    this.deslocamento += uint8.length;
  }

  adicionarArquivo(nome, conteudoBytes) {
    const nomeBytes = new TextEncoder().encode(nome);
    const crc = calcularCrc32(conteudoBytes);
    const tamanho = conteudoBytes.length;
    const deslocamentoLocal = this.deslocamento;

    const cabecalhoLocal = new Uint8Array(30 + nomeBytes.length);
    const dv = new DataView(cabecalhoLocal.buffer);
    dv.setUint32(0, 0x04034b50, true);
    dv.setUint16(4, 20, true);
    dv.setUint16(6, 0, true);
    dv.setUint16(8, 0, true);
    dv.setUint16(10, 0, true);
    dv.setUint16(12, 0x21, true);
    dv.setUint32(14, crc, true);
    dv.setUint32(18, tamanho, true);
    dv.setUint32(22, tamanho, true);
    dv.setUint16(26, nomeBytes.length, true);
    dv.setUint16(28, 0, true);
    cabecalhoLocal.set(nomeBytes, 30);

    this._adicionarBloco(cabecalhoLocal);
    this._adicionarBloco(conteudoBytes);

    this.registrosCentrais.push({ nomeBytes, crc, tamanho, deslocamentoLocal });
  }

  gerar() {
    const blocosCentrais = [];
    let tamanhoCentral = 0;

    for (const reg of this.registrosCentrais) {
      const central = new Uint8Array(46 + reg.nomeBytes.length);
      const dv = new DataView(central.buffer);
      dv.setUint32(0, 0x02014b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 20, true);
      dv.setUint16(8, 0, true);
      dv.setUint16(10, 0, true);
      dv.setUint16(12, 0, true);
      dv.setUint16(14, 0x21, true);
      dv.setUint32(16, reg.crc, true);
      dv.setUint32(20, reg.tamanho, true);
      dv.setUint32(24, reg.tamanho, true);
      dv.setUint16(28, reg.nomeBytes.length, true);
      dv.setUint16(30, 0, true);
      dv.setUint16(32, 0, true);
      dv.setUint16(34, 0, true);
      dv.setUint16(36, 0, true);
      dv.setUint32(38, 0, true);
      dv.setUint32(42, reg.deslocamentoLocal, true);
      central.set(reg.nomeBytes, 46);
      blocosCentrais.push(central);
      tamanhoCentral += central.length;
    }

    const deslocamentoCentral = this.deslocamento;
    blocosCentrais.forEach((b) => this._adicionarBloco(b));

    const eocd = new Uint8Array(22);
    const dv = new DataView(eocd.buffer);
    dv.setUint32(0, 0x06054b50, true);
    dv.setUint16(4, 0, true);
    dv.setUint16(6, 0, true);
    dv.setUint16(8, this.registrosCentrais.length, true);
    dv.setUint16(10, this.registrosCentrais.length, true);
    dv.setUint32(12, tamanhoCentral, true);
    dv.setUint32(16, deslocamentoCentral, true);
    dv.setUint16(20, 0, true);
    this._adicionarBloco(eocd);

    const total = this.blocos.reduce((soma, b) => soma + b.length, 0);
    const saida = new Uint8Array(total);
    let pos = 0;
    for (const b of this.blocos) { saida.set(b, pos); pos += b.length; }
    return saida;
  }
}

/* ---------------------------------------------------------------------
   3. UTILITÁRIOS
   --------------------------------------------------------------------- */
function escaparXml(texto) {
  return String(texto == null ? '' : texto)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function colunaParaLetra(indiceZeroBased) {
  let letra = '';
  let n = indiceZeroBased + 1;
  while (n > 0) {
    const resto = (n - 1) % 26;
    letra = String.fromCharCode(65 + resto) + letra;
    n = Math.floor((n - 1) / 26);
  }
  return letra;
}

/* ---------------------------------------------------------------------
   4. CONVERSOR HTML (do editor) -> PARÁGRAFOS/RUNS PARA O WORD
   --------------------------------------------------------------------- */
function processarNosInline(node, propriedadesHerdadas) {
  let runs = [];
  node.childNodes.forEach((filho) => {
    if (filho.nodeType === Node.TEXT_NODE) {
      if (filho.textContent) runs.push({ texto: filho.textContent, ...propriedadesHerdadas });
    } else if (filho.nodeType === Node.ELEMENT_NODE) {
      const tag = filho.tagName.toLowerCase();
      if (tag === 'br') {
        runs.push({ texto: '\n', ...propriedadesHerdadas });
        return;
      }
      const novasProps = { ...propriedadesHerdadas };
      if (tag === 'b' || tag === 'strong') novasProps.negrito = true;
      if (tag === 'i' || tag === 'em') novasProps.italico = true;
      if (tag === 'u') novasProps.sublinhado = true;
      runs = runs.concat(processarNosInline(filho, novasProps));
    }
  });
  return runs;
}

function blocoParaParagrafo(node, tipo) {
  const runs = processarNosInline(node, { negrito: false, italico: false, sublinhado: false });
  return {
    tipo: tipo || 'normal',
    runs: runs.length ? runs : [{ texto: '', negrito: false, italico: false, sublinhado: false }],
  };
}

function converterHtmlParaParagrafos(html) {
  const container = document.createElement('div');
  container.innerHTML = html || '';
  const paragrafos = [];

  Array.from(container.childNodes).forEach((node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      if (node.textContent.trim()) {
        paragrafos.push({ tipo: 'normal', runs: [{ texto: node.textContent, negrito: false, italico: false, sublinhado: false }] });
      }
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;

    const tag = node.tagName.toLowerCase();
    if (tag === 'ul' || tag === 'ol') {
      Array.from(node.children).forEach((li, indice) => {
        const paragrafo = blocoParaParagrafo(li, tag === 'ul' ? 'marcador' : 'numerado');
        if (tag === 'ol') paragrafo.numero = indice + 1;
        paragrafos.push(paragrafo);
      });
    } else if (tag === 'p' || tag === 'div') {
      paragrafos.push(blocoParaParagrafo(node, 'normal'));
    } else {
      paragrafos.push(blocoParaParagrafo(node, 'normal'));
    }
  });

  if (paragrafos.length === 0) {
    paragrafos.push({ tipo: 'normal', runs: [{ texto: '', negrito: false, italico: false, sublinhado: false }] });
  }
  return paragrafos;
}

/* ---------------------------------------------------------------------
   5. GERADOR DE .DOCX (Word)
   --------------------------------------------------------------------- */
function construirDocumentXml(paragrafos) {
  let corpo = '';

  paragrafos.forEach((p) => {
    let runsXml = '';

    if (p.tipo === 'marcador') runsXml += `<w:r><w:t xml:space="preserve">• </w:t></w:r>`;
    if (p.tipo === 'numerado') runsXml += `<w:r><w:t xml:space="preserve">${p.numero || 1}. </w:t></w:r>`;

    p.runs.forEach((r) => {
      let rpr = '';
      if (r.negrito || p.tipo === 'titulo') rpr += '<w:b/>';
      if (r.italico) rpr += '<w:i/>';
      if (r.sublinhado) rpr += '<w:u w:val="single"/>';
      if (p.tipo === 'titulo') rpr += '<w:sz w:val="32"/>';
      const rprXml = rpr ? `<w:rPr>${rpr}</w:rPr>` : '';
      const partes = String(r.texto).split('\n');
      partes.forEach((parte, indice) => {
        if (indice > 0) runsXml += '<w:br/>';
        runsXml += `<w:r>${rprXml}<w:t xml:space="preserve">${escaparXml(parte)}</w:t></w:r>`;
      });
    });

    corpo += `<w:p>${runsXml || '<w:r><w:t></w:t></w:r>'}</w:p>`;
  });

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
<w:body>${corpo}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417"/></w:sectPr></w:body>
</w:document>`;
}

function gerarDocxBlob(titulo, htmlConteudo) {
  const paragrafos = [
    { tipo: 'titulo', runs: [{ texto: titulo || 'Documento sem título', negrito: true, italico: false, sublinhado: false }] },
    ...converterHtmlParaParagrafos(htmlConteudo),
  ];

  const documentXml = construirDocumentXml(paragrafos);

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`;

  const relsRoot = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`;

  const coreProps = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:title>${escaparXml(titulo || '')}</dc:title>
<dc:creator>Clio App</dc:creator>
</cp:coreProperties>`;

  const zip = new EmpacotadorZip();
  const enc = new TextEncoder();
  zip.adicionarArquivo('[Content_Types].xml', enc.encode(contentTypes));
  zip.adicionarArquivo('_rels/.rels', enc.encode(relsRoot));
  zip.adicionarArquivo('docProps/core.xml', enc.encode(coreProps));
  zip.adicionarArquivo('word/document.xml', enc.encode(documentXml));

  const bytes = zip.gerar();
  return new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}

/* ---------------------------------------------------------------------
   6. GERADOR DE .XLSX (Excel)
   --------------------------------------------------------------------- */
function gerarXlsxBlob(titulo, dadosGrid) {
  let linhasXml = '';

  (dadosGrid || []).forEach((linha, indiceLinha) => {
    const numeroLinha = indiceLinha + 1;
    let celulasXml = '';
    linha.forEach((valor, indiceColuna) => {
      const texto = (valor == null ? '' : String(valor)).trim();
      if (texto === '') return;
      const ref = colunaParaLetra(indiceColuna) + numeroLinha;
      const ehNumero = /^-?\d+([.,]\d+)?$/.test(texto) && !isNaN(parseFloat(texto.replace(',', '.')));
      if (ehNumero) {
        celulasXml += `<c r="${ref}"><v>${escaparXml(texto.replace(',', '.'))}</v></c>`;
      } else {
        celulasXml += `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escaparXml(texto)}</t></is></c>`;
      }
    });
    if (celulasXml) linhasXml += `<row r="${numeroLinha}">${celulasXml}</row>`;
  });

  const sheetXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<sheetData>${linhasXml}</sheetData>
</worksheet>`;

  const nomeAba = (titulo || 'Planilha1').replace(/[\\/*?:\[\]]/g, ' ').substring(0, 28) || 'Planilha1';

  const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
</Types>`;

  const relsRoot = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>
</Relationships>`;

  const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets><sheet name="${escaparXml(nomeAba)}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;

  const workbookRels = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
</Relationships>`;

  const coreProps = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:title>${escaparXml(titulo || '')}</dc:title>
<dc:creator>Clio App</dc:creator>
</cp:coreProperties>`;

  const zip = new EmpacotadorZip();
  const enc = new TextEncoder();
  zip.adicionarArquivo('[Content_Types].xml', enc.encode(contentTypes));
  zip.adicionarArquivo('_rels/.rels', enc.encode(relsRoot));
  zip.adicionarArquivo('docProps/core.xml', enc.encode(coreProps));
  zip.adicionarArquivo('xl/workbook.xml', enc.encode(workbookXml));
  zip.adicionarArquivo('xl/_rels/workbook.xml.rels', enc.encode(workbookRels));
  zip.adicionarArquivo('xl/worksheets/sheet1.xml', enc.encode(sheetXml));

  const bytes = zip.gerar();
  return new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}

/* ---------------------------------------------------------------------
   7. COMPARTILHAR OU BAIXAR ARQUIVO (Web Share API com fallback de download)
   --------------------------------------------------------------------- */
async function compartilharOuBaixarArquivo(blob, nomeArquivo, aoConcluir) {
  try {
    const arquivo = new File([blob], nomeArquivo, { type: blob.type });
    if (navigator.canShare && navigator.canShare({ files: [arquivo] })) {
      await navigator.share({ files: [arquivo], title: nomeArquivo });
      if (aoConcluir) aoConcluir('compartilhado');
      return;
    }
  } catch (erro) {
    if (erro && erro.name === 'AbortError') {
      if (aoConcluir) aoConcluir('cancelado');
      return;
    }
    console.warn('Compartilhamento indisponível, baixando arquivo em vez disso:', erro);
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nomeArquivo;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  if (aoConcluir) aoConcluir('baixado');
}
