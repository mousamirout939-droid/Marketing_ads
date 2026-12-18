import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import { getCampaignPerformance, getChannelBreakdown, getDailySeries, getTotals } from './analyticsService.js';
import { dayKey } from '../utils/dates.js';
import { round } from '../utils/metrics.js';

function csvCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function csvRows(rows) {
  return rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export async function gatherReport(workspaceId, range, channel = 'all') {
  const [totals, series, channels, campaigns] = await Promise.all([
    getTotals(workspaceId, range.start, range.end, channel && channel !== 'all' ? { channel } : {}),
    getDailySeries(workspaceId, range.start, range.end, channel && channel !== 'all' ? { channel } : {}),
    getChannelBreakdown(workspaceId, range.start, range.end),
    getCampaignPerformance(workspaceId, range.start, range.end, { channel }),
  ]);
  return { totals, series, channels, campaigns, channel };
}

const KPI_LABELS = [
  ['spend', 'Spend', '$'],
  ['impressions', 'Impressions', ''],
  ['clicks', 'Clicks', ''],
  ['leads', 'Leads', ''],
  ['conversions', 'Conversions', ''],
  ['revenue', 'Revenue', '$'],
  ['ctr', 'CTR', '%'],
  ['cpc', 'CPC', '$'],
  ['cpa', 'CPA', '$'],
  ['roi', 'ROI', '%'],
];

export function buildCsv({ totals, series, channels, campaigns }, range) {
  const lines = [];
  lines.push(['Orbit Marketing Report']);
  lines.push(['Range', `${dayKey(range.start)} to ${dayKey(range.end)}`]);
  lines.push(['Generated', new Date().toISOString()]);
  lines.push(['Data source', 'MongoDB workspace metrics (demo data, no external ad API connected)']);
  lines.push([]);
  lines.push(['Summary metric', 'Value']);
  KPI_LABELS.forEach(([key, label]) => lines.push([label, totals[key]]));
  lines.push([]);
  lines.push(['Date', 'Impressions', 'Clicks', 'Leads', 'Conversions', 'Spend', 'Revenue', 'CTR %', 'ROI %']);
  series.forEach((d) => lines.push([d.date, d.impressions, d.clicks, d.leads, d.conversions, d.spend, d.revenue, d.ctr, d.roi]));
  lines.push([]);
  lines.push(['Channel', 'Campaigns', 'Impressions', 'Clicks', 'Leads', 'Conversions', 'Spend', 'Revenue', 'CTR %', 'ROI %']);
  channels.forEach((c) => lines.push([c.fullLabel, c.campaigns, c.impressions, c.clicks, c.leads, c.conversions, c.spend, c.revenue, c.ctr, c.roi]));
  lines.push([]);
  lines.push(['Campaign', 'Channel', 'Status', 'Budget', 'Spend', 'Impressions', 'Clicks', 'Leads', 'Conversions', 'Revenue', 'CTR %', 'CPA', 'ROI %']);
  campaigns.forEach((c) =>
    lines.push([c.name, c.channel, c.status, c.totalBudget, c.metrics.spend, c.metrics.impressions, c.metrics.clicks, c.metrics.leads, c.metrics.conversions, c.metrics.revenue, c.metrics.ctr, c.metrics.cpa, c.metrics.roi])
  );
  return { buffer: Buffer.from(csvRows(lines), 'utf8'), contentType: 'text/csv; charset=utf-8', extension: 'csv' };
}

function pdfMoney(value) {
  return `$${Number(value || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}`;
}

export function buildPdf({ totals, series, channels, campaigns }, range) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ margin: 42, size: 'A4', bufferPages: true });
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve({ buffer: Buffer.concat(chunks), contentType: 'application/pdf', extension: 'pdf' }));
    doc.on('error', reject);

    const ink = '#191437';
    const muted = '#6E6A85';
    const purple = '#6D4AFF';

    doc.rect(0, 0, doc.page.width, 118).fill('#171231');
    doc.fillColor('#C9BFFF').fontSize(9).font('Helvetica-Bold').text('ORBIT / CAMPAIGN INTELLIGENCE', 42, 32, { characterSpacing: 1 });
    doc.fillColor('#FFFFFF').fontSize(24).font('Helvetica-Bold').text('Marketing performance report', 42, 50);
    doc.fillColor('#A99EE6').fontSize(9).font('Helvetica').text(`${dayKey(range.start)} — ${dayKey(range.end)}  ·  Generated ${new Date().toLocaleDateString('en-US')}`, 42, 84);

    let y = 142;
    const cardWidth = (doc.page.width - 84 - 24) / 3;
    const cards = [
      ['Spend', pdfMoney(totals.spend)],
      ['Revenue', pdfMoney(totals.revenue)],
      ['ROI', `${totals.roi}%`],
      ['Clicks', totals.clicks.toLocaleString()],
      ['Leads', totals.leads.toLocaleString()],
      ['Conversions', totals.conversions.toLocaleString()],
    ];
    cards.forEach(([label, value], index) => {
      const col = index % 3;
      const row = Math.floor(index / 3);
      const x = 42 + col * (cardWidth + 12);
      const cy = y + row * 64;
      doc.roundedRect(x, cy, cardWidth, 52, 6).fill('#F4F1FF');
      doc.fillColor(muted).fontSize(7.5).font('Helvetica-Bold').text(label.toUpperCase(), x + 10, cy + 9, { characterSpacing: 0.5 });
      doc.fillColor(ink).fontSize(16).font('Helvetica-Bold').text(value, x + 10, cy + 23);
    });
    y += 146;

    doc.fillColor(ink).fontSize(13).font('Helvetica-Bold').text('Campaign breakdown', 42, y);
    y += 20;
    const columns = [
      { label: 'Campaign', width: 176 },
      { label: 'Channel', width: 58 },
      { label: 'Spend', width: 60 },
      { label: 'Leads', width: 42 },
      { label: 'Conv.', width: 42 },
      { label: 'CTR', width: 46 },
      { label: 'ROI', width: 50 },
    ];
    const drawHeader = () => {
      doc.rect(42, y, doc.page.width - 84, 20).fill('#EDE9FB');
      let x = 48;
      columns.forEach((col) => {
        doc.fillColor('#4B416F').fontSize(7.5).font('Helvetica-Bold').text(col.label.toUpperCase(), x, y + 7, { width: col.width });
        x += col.width;
      });
      y += 20;
    };
    drawHeader();
    campaigns.forEach((campaign, index) => {
      if (y > doc.page.height - 70) {
        doc.addPage();
        y = 48;
        drawHeader();
      }
      if (index % 2 === 0) doc.rect(42, y, doc.page.width - 84, 19).fill('#FAF9FE');
      const values = [
        campaign.name.length > 32 ? `${campaign.name.slice(0, 31)}…` : campaign.name,
        campaign.channel,
        pdfMoney(campaign.metrics.spend),
        String(campaign.metrics.leads),
        String(campaign.metrics.conversions),
        `${campaign.metrics.ctr}%`,
        `${campaign.metrics.roi}%`,
      ];
      let x = 48;
      values.forEach((value, i) => {
        doc.fillColor(i === 0 ? ink : muted).fontSize(8).font(i === 0 ? 'Helvetica-Bold' : 'Helvetica').text(value, x, y + 6, { width: columns[i].width, ellipsis: true });
        x += columns[i].width;
      });
      y += 19;
    });

    y += 22;
    if (y > doc.page.height - 120) {
      doc.addPage();
      y = 48;
    }
    doc.fillColor(ink).fontSize(13).font('Helvetica-Bold').text('Channel comparison', 42, y);
    y += 20;
    channels.forEach((channel) => {
      doc.fillColor(muted).fontSize(8.5).font('Helvetica-Bold').text(channel.fullLabel, 42, y, { width: 150 });
      doc.fillColor(ink).font('Helvetica').text(`${pdfMoney(channel.spend)} spend`, 200, y, { width: 90, align: 'right' });
      doc.fillColor(purple).text(`${channel.roi}% ROI`, 300, y, { width: 70, align: 'right' });
      doc.fillColor(muted).text(`${channel.clicks.toLocaleString()} clicks`, 380, y, { width: 90, align: 'right' });
      doc.fillColor(muted).text(`${channel.leads} leads`, 480, y, { width: 60, align: 'right' });
      y += 17;
    });

    y += 18;
    doc.fillColor(muted).fontSize(7.5).font('Helvetica').text(
      'About this report: figures are calculated from campaign metric records stored in your Orbit workspace. This demo does not call Google Ads or Meta Ads APIs, and seeded records are labelled Sample data.',
      42,
      Math.min(y, doc.page.height - 60),
      { width: doc.page.width - 84, lineGap: 2 }
    );

    const pages = doc.bufferedPageRange();
    for (let i = 0; i < pages.count; i += 1) {
      doc.switchToPage(i);
      doc.fillColor('#918AAE').fontSize(7).font('Helvetica').text(`Orbit · Page ${i + 1} of ${pages.count}`, 42, doc.page.height - 28, { width: doc.page.width - 84, align: 'right' });
    }
    doc.end();
  });
}

export async function buildXlsx(data, range) {
  const { totals, series, channels, campaigns } = data;
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Orbit Marketing Suite';
  workbook.created = new Date();

  const summary = workbook.addWorksheet('Summary');
  summary.columns = [{ width: 26 }, { width: 22 }];
  summary.mergeCells('A1:B1');
  summary.getCell('A1').value = 'Orbit marketing performance report';
  summary.getCell('A1').font = { size: 18, bold: true, color: { argb: 'FF191437' } };
  summary.addRow([]);
  summary.addRow(['Range', `${dayKey(range.start)} to ${dayKey(range.end)}`]);
  summary.addRow(['Generated', new Date().toLocaleString()]);
  summary.addRow(['Data source', 'MongoDB workspace metrics · demo data']);
  summary.addRow([]);
  summary.addRow(['Metric', 'Value']).font = { bold: true };
  KPI_LABELS.forEach(([key, label]) => summary.addRow([label, totals[key]]));
  summary.getColumn(1).font = { bold: true, color: { argb: 'FF3A3357' } };

  const daily = workbook.addWorksheet('Daily metrics');
  daily.columns = [
    { header: 'Date', key: 'date', width: 14 },
    { header: 'Impressions', key: 'impressions', width: 14 },
    { header: 'Clicks', key: 'clicks', width: 10 },
    { header: 'Leads', key: 'leads', width: 10 },
    { header: 'Conversions', key: 'conversions', width: 13 },
    { header: 'Spend', key: 'spend', width: 12 },
    { header: 'Revenue', key: 'revenue', width: 12 },
    { header: 'CTR %', key: 'ctr', width: 10 },
    { header: 'ROI %', key: 'roi', width: 10 },
  ];
  series.forEach((row) => daily.addRow(row));
  styleHeader(daily);
  daily.getColumn('spend').numFmt = '$#,##0.00';
  daily.getColumn('revenue').numFmt = '$#,##0.00';

  const channelSheet = workbook.addWorksheet('Channels');
  channelSheet.columns = [
    { header: 'Channel', key: 'fullLabel', width: 20 },
    { header: 'Campaigns', key: 'campaigns', width: 12 },
    { header: 'Impressions', key: 'impressions', width: 14 },
    { header: 'Clicks', key: 'clicks', width: 11 },
    { header: 'Leads', key: 'leads', width: 10 },
    { header: 'Conversions', key: 'conversions', width: 13 },
    { header: 'Spend', key: 'spend', width: 12 },
    { header: 'Revenue', key: 'revenue', width: 12 },
    { header: 'CTR %', key: 'ctr', width: 10 },
    { header: 'ROI %', key: 'roi', width: 10 },
  ];
  channels.forEach((row) => channelSheet.addRow(row));
  styleHeader(channelSheet);

  const campaignSheet = workbook.addWorksheet('Campaigns');
  campaignSheet.columns = [
    { header: 'Campaign', key: 'name', width: 38 },
    { header: 'Channel', key: 'channel', width: 12 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Budget', key: 'budget', width: 12 },
    { header: 'Spend', key: 'spend', width: 12 },
    { header: 'Impressions', key: 'impressions', width: 14 },
    { header: 'Clicks', key: 'clicks', width: 10 },
    { header: 'Leads', key: 'leads', width: 10 },
    { header: 'Conversions', key: 'conversions', width: 13 },
    { header: 'Revenue', key: 'revenue', width: 12 },
    { header: 'CTR %', key: 'ctr', width: 10 },
    { header: 'CPA', key: 'cpa', width: 10 },
    { header: 'ROI %', key: 'roi', width: 10 },
  ];
  campaigns.forEach((c) =>
    campaignSheet.addRow({ name: c.name, channel: c.channel, status: c.status, budget: c.totalBudget, ...c.metrics })
  );
  styleHeader(campaignSheet);
  ['budget', 'spend', 'revenue', 'cpa'].forEach((key) => {
    campaignSheet.getColumn(key).numFmt = '$#,##0.00';
  });

  const buffer = await workbook.xlsx.writeBuffer();
  return { buffer: Buffer.from(buffer), contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', extension: 'xlsx' };
}

function styleHeader(sheet) {
  const row = sheet.getRow(1);
  row.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  row.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF6D4AFF' } };
  row.height = 22;
  sheet.views = [{ state: 'frozen', ySplit: 1 }];
}

export async function buildReport(workspaceId, range, format = 'csv', channel = 'all') {
  const data = await gatherReport(workspaceId, range, channel);
  const base = `orbit-report-${dayKey(range.start)}-${dayKey(range.end)}`;
  if (format === 'pdf') {
    const result = await buildPdf(data, range);
    return { ...result, filename: `${base}.pdf` };
  }
  if (format === 'xlsx') {
    const result = await buildXlsx(data, range);
    return { ...result, filename: `${base}.xlsx` };
  }
  const result = buildCsv(data, range);
  return { ...result, filename: `${base}.csv` };
}
