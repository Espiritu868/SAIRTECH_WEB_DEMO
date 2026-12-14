import pdfMake from "pdfmake/build/pdfmake";
import pdfFonts from "pdfmake/build/vfs_fonts";

// Inicializar fuentes
(pdfMake as any).vfs = pdfFonts && (pdfFonts as any).pdfMake ? (pdfFonts as any).pdfMake.vfs : pdfFonts;

export const generarPdfKnijico = (pantallas: any[], lotes: any[]) => {
  const pantallasConStock = pantallas.filter(p => p.stock > 0);
  const pantallasAgotadas = pantallas.filter(p => p.stock === 0);

  // 1. BALANCEO DE CAJAS (Solo para pantallas que físicamente ocupan espacio)
  // Agrupar por Lote y luego por Caja
  const boxesByLote: Record<string, Record<number, any[]>> = {};
  pantallasConStock.forEach(p => {
    const loteId = p.id_lote.toString();
    const caja = Number(p.numero_caja);
    if (!boxesByLote[loteId]) boxesByLote[loteId] = {};
    if (!boxesByLote[loteId][caja]) boxesByLote[loteId][caja] = [];
    boxesByLote[loteId][caja].push(p);
  });

  const recomendaciones: string[] = [];

  Object.entries(boxesByLote).forEach(([loteId, cajas]) => {
    const loteInfo = lotes.find(l => l.id_lote.toString() === loteId);
    const nombreLote = loteInfo ? loteInfo.nombre_lote : `LOTE ${loteId}`;

    const cajaNumbers = Object.keys(cajas).map(Number);
    
    // Cajas con sobrecupo (> 10)
    const overfilled = cajaNumbers.filter(c => cajas[c].length > 10);
    // Cajas con espacio (< 10)
    const underfilled = cajaNumbers.filter(c => cajas[c].length < 10);

    overfilled.forEach(cajaLlena => {
      let excess = cajas[cajaLlena].length - 10;
      let currentIndex = 10; // Empezamos a mover a partir del elemento 11
      
      underfilled.forEach(cajaVacia => {
        if (excess <= 0) return;
        const espacioLibre = 10 - cajas[cajaVacia].length;
        if (espacioLibre > 0) {
          const cantidadAMover = Math.min(excess, espacioLibre);
          
          for (let i = 0; i < cantidadAMover; i++) {
            const p = cajas[cajaLlena][currentIndex];
            recomendaciones.push(
              `Mover: ${p.modelo_equipo} de ${nombreLote} Caja ${cajaLlena}  -->  ${nombreLote} Caja ${cajaVacia}`
            );
            currentIndex++;
          }
          
          cajas[cajaVacia].length += cantidadAMover; // Pseudo-update para el algoritmo
          excess -= cantidadAMover;
        }
      });
      
      // Si todavía hay exceso y no hay cajas vacías, recomendar nueva caja
      if (excess > 0) {
        recomendaciones.push(`Atención: ${nombreLote} Caja ${cajaLlena} sigue excediendo el límite por ${excess} modelos. ¡Cree una caja nueva!`);
      }
    });
  });

  // 2. CONSTRUIR TABLA DEL PDF
  const tableBody = [
    [
      { text: 'ID', style: 'tableHeader' },
      { text: 'Lote / Caja', style: 'tableHeader' },
      { text: 'Modelo (Dinámico)', style: 'tableHeader' },
      { text: 'Stock', style: 'tableHeader' },
      { text: 'Costo (L)', style: 'tableHeader' },
      { text: 'P. Mayorista (L)', style: 'tableHeader' },
      { text: 'P. Final (L)', style: 'tableHeader' }
    ]
  ];

  let totalStock = 0;
  let totalCosto = 0;

  pantallas.forEach(p => {
    totalStock += p.stock;
    totalCosto += (Number(p.precio_compra) * p.stock);
    
    const nombreLote = p.Lote?.nombre_lote || `LOTE ${p.id_lote}`;
    const nombreDinamico = `${p.modelo_equipo} L${p.Lote?.nombre_lote ? p.Lote.nombre_lote.replace(/Lote\s*/i, '') : p.id_lote} C${p.numero_caja}`;

    tableBody.push([
      p.id_pantalla.toString(),
      `${nombreLote}\nCaja: ${p.numero_caja}`,
      nombreDinamico,
      p.stock.toString(),
      Number(p.precio_compra).toFixed(2),
      Number(p.precio_tecnico).toFixed(2),
      Number(p.precio_cliente).toFixed(2)
    ]);
  });

  const recomendacionesContent = recomendaciones.length > 0 
    ? {
        ul: recomendaciones.map(r => ({ text: r, margin: [0, 2] })),
        margin: [0, 10, 0, 20]
      }
    : { text: "Excelente: Todas las cajas están balanceadas (máx. 10 modelos/caja).", italics: true, color: 'gray', margin: [0, 10, 0, 20] };

  const agotadasContent = pantallasAgotadas.length > 0
    ? {
        ul: pantallasAgotadas.map(p => {
          const nombreLote = p.Lote?.nombre_lote || `LOTE ${p.id_lote}`;
          return { text: `[ID: ${p.id_pantalla}] Pedir o Eliminar: ${p.modelo_equipo} (Estaba en ${nombreLote} Caja ${p.numero_caja})`, margin: [0, 2] };
        }),
        margin: [0, 10, 0, 20],
        color: '#dc2626'
      }
    : { text: "No hay pantallas agotadas (stock 0).", italics: true, color: '#9ca3af', margin: [0, 10, 0, 20] };

  // 3. GENERAR DOCUMENTO
  const docDefinition: any = {
    background: function (currentPage: any, pageSize: any) {
      return {
        canvas: [
          { type: 'rect', x: 0, y: 0, w: pageSize.width, h: pageSize.height, color: '#0f172a' } // slate-900
        ]
      };
    },
    content: [
      { text: 'Reporte Avanzado de Pantallas Knijico', style: 'header' },
      { text: `Fecha de Generación: ${new Date().toLocaleString()}`, style: 'subheader' },
      
      { text: 'Resumen Global', style: 'sectionHeader' },
      {
        columns: [
          { text: `Modelos Únicos: ${pantallas.length}`, bold: true },
          { text: `Stock Total: ${totalStock} unid.`, bold: true },
          { text: `Valor Inventario (Costo): L. ${totalCosto.toFixed(2)}`, bold: true }
        ],
        margin: [0, 0, 0, 20]
      },

      { text: 'Balance de Reorganización de Cajas (Máx. 10 modelos por caja)', style: 'sectionHeader' },
      recomendacionesContent,

      { text: 'Pantallas Agotadas (Recomendación de Pedido)', style: 'sectionHeader' },
      agotadasContent,

      { text: 'Detalle de Inventario', style: 'sectionHeader' },
      {
        table: {
          headerRows: 1,
          widths: ['auto', 'auto', '*', 'auto', 'auto', 'auto', 'auto'],
          body: tableBody
        },
        layout: {
          hLineWidth: function (i: number, node: any) { return (i === 0 || i === node.table.body.length) ? 0 : 1; },
          vLineWidth: function (i: number, node: any) { return 0; },
          hLineColor: function (i: number, node: any) { return '#334155'; },
          paddingTop: function (i: number, node: any) { return 5; },
          paddingBottom: function (i: number, node: any) { return 5; },
        }
      }
    ],
    styles: {
      header: {
        fontSize: 18,
        bold: true,
        color: '#f97316', // orange-500
        margin: [0, 0, 0, 5]
      },
      subheader: {
        fontSize: 10,
        color: '#9ca3af', // gray-400
        margin: [0, 0, 0, 20]
      },
      sectionHeader: {
        fontSize: 14,
        bold: true,
        color: '#f3f4f6', // gray-100
        margin: [0, 10, 0, 10]
      },
      tableHeader: {
        bold: true,
        fontSize: 11,
        color: '#f97316', // orange-500
        fillColor: '#1e293b' // slate-800
      }
    },
    defaultStyle: {
      fontSize: 9,
      color: '#e2e8f0' // slate-200
    }
  };

  pdfMake.createPdf(docDefinition).download('Reporte_Knijico.pdf');
};
