import { VIDEO_TYPES, STUDIO_URL } from './videotypes.js';

const FOOTER = `RouteReel — ${STUDIO_URL}`;
const L = (lang) => (lang === 'zh' ? 'zh' : 'en');

const MODE_NAMES = {
  en: { flight: 'flight', train: 'train', car: 'car', moto: 'motorbike', walk: 'walk', boat: 'boat' },
  zh: { flight: '飞机', train: '火车', car: '汽车', moto: '摩托', walk: '步行', boat: '轮船' },
};

const withFooter = (lines) => [...lines, '', FOOTER].join('\n');

function legLines(legs, warnings, lang) {
  const zh = L(lang) === 'zh';
  const lines = legs.map((l, i) => {
    const parts = [
      `${i + 1}. ${l.from.name} → ${l.to.name}`,
      MODE_NAMES[L(lang)][l.mode] + (l.modeInferred ? (zh ? '（按距离推断）' : ' (inferred from distance)') : ''),
      zh ? `直线 ${l.km} km / ${l.mi} mi` : `${l.km} km / ${l.mi} mi straight-line`,
    ];
    if (l.day !== null) parts.push(zh ? `第 ${l.day} 天` : `Day ${l.day}`);
    return parts.join(' · ');
  });
  for (const w of warnings) lines.push(zh ? `注意：第一站没有上一段，它的交通方式、细分和天数已忽略。` : `Note: ${w}`);
  lines.push(zh ? '距离为两地直线距离，不是道路里程。' : 'Distances are straight-line between places, not road distance.');
  return lines;
}

export function formatLegs(legs, warnings = [], lang = 'en') {
  return withFooter(legLines(legs, warnings, lang));
}

export function formatCreated({ path, legs, warnings = [] }, lang = 'en') {
  const zh = L(lang) === 'zh';
  const lines = zh
    ? [
        `路线文件已生成：${path}`,
        '',
        ...legLines(legs, warnings, lang),
        '',
        '导入步骤：',
        `1. 打开 ${STUDIO_URL}`,
        '2. 点顶部项目菜单，选「打开路线文件」（界面是英文时叫 Open route file）。',
        '3. 选上面这个文件，然后播放或导出视频。',
      ]
    : [
        `Route file created: ${path}`,
        '',
        ...legLines(legs, warnings, lang),
        '',
        'To open it:',
        `1. Go to ${STUDIO_URL}`,
        '2. Open the project menu at the top and choose "Open route file".',
        '3. Pick the file above, then play or export the video.',
      ];
  return withFooter(lines);
}

export function formatProblems(problems, lang = 'en') {
  const zh = L(lang) === 'zh';
  const lines = problems.map((p) => {
    const where = p.index == null ? '' : zh ? `第 ${p.index + 1} 站 · ` : `stop ${p.index + 1} · `;
    return `- ${where}${p.field} · ${p.message}`;
  });
  lines.push(zh ? '文件没有生成，请修正后重试。' : 'The file was not created. Fix the problems above and try again.');
  return withFooter(lines);
}

export function formatIoError(err, lang = 'en') {
  const zh = L(lang) === 'zh';
  const msg = String(err?.message ?? err).replace(/^(INPUT|IO): /, '');
  return withFooter([
    zh ? `写文件失败：${msg}` : `Could not write the file: ${msg}`,
    zh ? '文件没有生成。请换一个有写入权限的 out_dir 再试。' : 'The file was not created. Try another out_dir that you can write to.',
  ]);
}

export function formatVideoTypes(lang = 'en') {
  const zh = L(lang) === 'zh';
  const lines = [zh ? 'RouteReel 能做的 8 类地图视频：' : 'The 8 kinds of map video RouteReel makes:', ''];
  for (const v of VIDEO_TYPES) {
    lines.push(`- ${v[L(lang)].title}: ${v[L(lang)].desc}`, `  ${v.url}`);
  }
  lines.push('', zh ? `在工作室里直接做：${STUDIO_URL}` : `Make one in the studio: ${STUDIO_URL}`);
  return withFooter(lines);
}
