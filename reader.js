// Finds job positions in the text of a posting. Runs in the browser; nothing is sent anywhere.
// readPosting(text, 'YYYY-MM-DD') -> [{ title, office, email, closes, check: [things to confirm] }]
const readPosting = (() => {
  const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
  const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
  const CLOSING = /deadline|clos(?:es|ing)|until|not later than|no later than|on or before|last day|valid (?:thru|through)|apply by|submi\w*[^.]{0,80}\b(?:by|before)\b|expir/i;
  const NOT_CLOSING = /\bposted|date of (?:posting|publication)|published|interview|exam(?:ination)? (?:date|on|will)|start date|effectiv/i;
  const JOB = /\b(?:aide|officer|clerk|assistant|programmer|technologist|technician|analyst|engineer|nurse|teacher|manager|specialist|encoder|accountant|driver|secretary|supervisor|developer|designer|representative|associate|coordinator|administrator|cashier|bookkeeper|librarian|attorney|agriculturist|midwife|operator|inspector|instructor|professor|agent|intern|controller|tester|editor|writer|receptionist|consultant|auditor|architect|economist|statistician|pharmacist|physician|dentist|foreman|laborer|utility worker|staff|crew|guard|helper|electrician|mechanic|plumber|carpenter|cook|barista|planner|examiner|registrar|principal|counselor|therapist|lineman|surveyor|draftsman|treasurer|assessor)\b/i;
  const OFFICE = /\b(?:government|office of|department|deped|ched|tesda|dilg|dswd|dole|doh|dpwh|denr|municipality|municipal|city of|province of|schools? division|regional office|university|college|hospital|medical center|bureau|commission|authority|agency|bank|corporation|corp|company|inc|cooperative|foundation|solutions|services)\b/i;
  const OTHER = /^(?:education|experience|training|eligibility|salary|compensation|monthly|competenc|qualification|requirement|dut(?:y|ies)|responsib|address|attention|attn|dear|to:|thru|through|contact|note|item no|sg|status|number of|no\. of|benefits|how to|interested|qualified applicants|please|submit|send|email|e-mail|kindly|must|with |at least|bachelor|graduate|knowledge|preferably|willing)/i;
  const EMAIL = /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g;
  const pad = n => String(n).padStart(2, '0');
  const tidy = s => s.replace(/^[\s•●▪■◆➢➤►*✓✔✅📌🔹🔸–—-]+/u, '').replace(/^(?:\(?\d{1,2}[.)]|[a-h][.)])\s+/i, '').replace(/[\s:;,|•–—-]+$/, '').replace(/\s+/g, ' ').trim();

  function dates(line, today) {
    const found = [], add = (y, m, d, unsure, index) => {
      y = Number(y); m = Number(m); d = Number(d);
      const noYear = !y;
      if (noYear) { y = Number(today.slice(0, 4)); if (`${y}-${pad(m)}-${pad(d)}` < today) y++; }
      if (y < 100) y += 2000;
      const t = new Date(Date.UTC(y, m - 1, d));
      if (m >= 1 && m <= 12 && t.getUTCMonth() === m - 1 && t.getUTCDate() === d && y > 2000 && y < 2100) found.push({ date: `${y}-${pad(m)}-${pad(d)}`, unsure: unsure || (noYear && 'The post gives no year for the closing date'), index });
    };
    const month = s => MONTHS.indexOf(s.slice(0, 3).toLowerCase()) + 1;
    let rest = line;
    const take = (re, fn) => { rest = rest.replace(re, (...a) => { const i = a.findIndex((x, n) => n > 0 && typeof x === 'number'); fn(a, a[i]); return ' '.repeat(a[0].length); }); };
    // December 19-29, 2026 (keeps the last day), December 29, 2026, Dec. 29
    take(new RegExp(`\\b${MON}\\.?\\s*(?:\\d{1,2}\\s*(?:-|–|to|and|&)\\s*)?(\\d{1,2})(?:st|nd|rd|th)?\\b(?:\\s*,?\\s*(20\\d\\d))?`, 'gi'), (a, i) => add(a[3], month(a[1]), a[2], '', i));
    take(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MON}\\.?(?:\\s*,?\\s*(20\\d\\d))?\\b`, 'gi'), (a, i) => add(a[3], month(a[2]), a[1], '', i));
    take(/\b(20\d\d)[-/.](\d{1,2})[-/.](\d{1,2})\b/g, (a, i) => add(a[1], a[2], a[3], '', i));
    take(/\b(\d{1,2})[/.-](\d{1,2})[/.-](20\d\d|\d\d)\b/g, (a, i) => {
      const [x, y] = [Number(a[1]), Number(a[2])];
      if (x > 12) add(a[3], y, x, '', i); else add(a[3], x, y, y <= 12 && x !== y && 'The day and month could be the other way around', i);
    });
    return found.sort((a, b) => a.index - b.index);
  }

  function closing(lines, today) {
    const out = [];
    lines.forEach((line, i) => {
      // The words and the date are often split over two lines, above all in screenshots.
      const both = line + ' ' + (lines[i + 1] || ''), here = both.match(CLOSING);
      if (!here || here.index >= line.length) return;
      const end = here.index + here[0].length, list = dates(both, today).filter(d => d.index > here.index && !NOT_CLOSING.test(both.slice(end, d.index)) && (d.index < line.length || d.index - end < 60 && !dates(line.slice(end), today).length));
      list.forEach(d => out.push({ ...d, line: i }));
    });
    return out;
  }

  const isTitle = s => s.length > 3 && s.length <= 110 && JOB.test(s) && !OTHER.test(s) && !/[@?!]|https?:|₱|\bphp\b/i.test(s) && !/\b(?:we are|we're|you|your|our|will be|shall|should|is|are|has|have|must|years?|degree|relevant|hours of)\b/i.test(s) && !/\.\s+\w/.test(s.replace(/\b(?:no|sr|jr|st|dr)\./gi, '')) && s.split(' ').length <= 16 && /[A-Z]/.test(s);

  return function readPosting(text, today) {
    const lines = String(text || '').replace(/\r/g, '').split(/\n|\t{2,}/).map(l => l.replace(/\s+/g, ' ').trim()).filter(Boolean).slice(0, 2000);
    const titles = [], sendTo = lines.findIndex(l => /\b(?:address(?:ed)? (?:to|below)|(?:send|submit|forward)\b.*\b(?:to|below))\b/i.test(l));
    const push = (title, line) => { title = tidy(title); if (title && title.length <= 160 && !titles.some(t => t.title.toLowerCase() === title.toLowerCase())) titles.push({ title, line }); };
    lines.forEach((line, i) => {
      const label = line.match(/^\W*(?:job title|position(?: title)?|vacant position|vacancy|job position|role|title)s?\s*(?:\(s\))?\s*[:–-]\s*(.*)$/i);
      if (label) { const v = tidy(label[1]) || (lines[i + 1] && !/:/.test(lines[i + 1]) ? lines[i + 1] : ''); if (v && !/^(?:qualif|dut)/i.test(v)) push(v, i); return; }
      const hiring = line.match(/\b(?:hiring|looking for|in need of|applications? for(?: the)?(?: position of)?|position of)\s*:?\s+(?:an?\s+|the\s+)?([^.!?@]{4,90})/i);
      if (hiring && JOB.test(hiring[1]) && !/\b(?:you|your|who|are)\b/i.test(hiring[1])) { push(hiring[1].replace(/\s+(?:at|in|for|to join|with)\s+.*$/i, ''), i); return; }
      const t = tidy(line);
      // Below "send to", or under a person's name, a job title is who to write to.
      if (sendTo >= 0 && i > sendTo && titles.length || /^(?:hon|mr|ms|mrs|atty|dr|engr)\b\.?/i.test(lines[i - 1] || '')) return;
      if (isTitle(t) && !(OFFICE.test(t) && /^(?:provincial|municipal|city)?\s*(?:government|office|department|human resource)/i.test(t))) push(t, i);
    });
    // "Plantilla Item No. 23" on the line under a title belongs to it
    titles.forEach(t => { const n = lines[t.line + 1]; if (n && /^\W*(?:plantilla )?item (?:no|number)\b/i.test(n) && !/item no/i.test(t.title)) t.title += ' – ' + tidy(n); });

    const labelled = lines.map(l => l.match(/^\W*(?:company|agency|office|employer|organi[sz]ation|school|department)(?: name)?\s*[:–-]\s*(.{3,})$/i)).find(Boolean);
    const officeLine = lines.find(l => l.length <= 90 && OFFICE.test(l) && !/[@:]/.test(l) && !OTHER.test(l) && !JOB.test(l) && !/\b(?:is|are|will|hiring|you|your|must|with)\b/i.test(l) && l.split(' ').length <= 12);
    const named = lines.map(l => l.match(/^(?:the\s+)?([A-Z][^.,!?@]{3,70}?)\s+(?:is|are)\s+(?:now\s+|currently\s+|urgently\s+)?(?:hiring|looking|accepting|in need)/i)).find(m => m && !/^we$/i.test(m[1]));
    const office = tidy(labelled?.[1] || officeLine || named?.[1] || '');

    const mails = lines.flatMap((l, i) => (l.replace(/\s*@\s*/g, '@').match(EMAIL) || []).map(m => ({ mail: m.replace(/\.$/, '').toLowerCase(), good: /send|submit|email|e-mail|apply|application|resume|forward/i.test((lines[i - 1] || '') + l) })));
    const email = (mails.find(m => m.good) || mails[0])?.mail || '';
    const ends = closing(lines, today), anyDate = lines.some(l => dates(l, today).length);
    const list = titles.length ? titles : [{ title: tidy(lines.find(l => l.length > 3 && l.length <= 90) || ''), line: 0, guess: true }];

    return list.slice(0, 40).map((t, i) => {
      const stop = list[i + 1]?.line ?? Infinity, check = [];
      const own = ends.filter(d => d.line >= t.line && d.line < stop);
      // A date under one title counts for that title only when the post gives several dates.
      const several = new Set(ends.map(d => d.date)).size > 1, d = several ? own[0] : ends[0];
      if (t.guess) check.push('No clear job title was found');
      if (!d) check.push(several ? 'The post gives several closing dates, and it is not clear which is for this job' : anyDate ? 'There are dates in the post, but none is clearly the closing date' : 'No closing date was found');
      else {
        if (d.unsure) check.push(d.unsure);
        if (d.date < today) check.push('This closing date has passed');
      }
      if (new Set(mails.map(m => m.mail)).size > 1) check.push('The post has more than one email address');
      return { title: t.title, office, email, closes: d?.date || '', check };
    }).filter(x => x.title || x.office || x.email || x.closes);
  };
})();
if (typeof module !== 'undefined') module.exports = readPosting;
