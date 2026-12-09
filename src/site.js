'use strict';
const D=JSON.parse(document.getElementById('site-data').textContent);
const $=id=>document.getElementById(id);
const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ext=(url,label,cls='')=>`<a class="${esc(cls)}" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>`;
// Preprints use the original arXiv v1 timestamp (UTC), never the latest revision date. Manuscripts without a verified day retain their existing year/month.
const preprintOrderKey=p=>p.firstSubmitted||`${p.year}-${String(p.month||0).padStart(2,'0')}-00`;
// Online-first publications precede dated journal publications; preprints follow, then other manuscripts.
const publicationOrderKey=p=>p.publishedDate||`${p.year}-${String(p.month||0).padStart(2,'0')}-00`;
const categoryOrder=p=>p.id!=null?(/online first|early view|ahead of print|advance online/i.test(p.detail||'')?0:1):2;
const sortP=(a,b)=>categoryOrder(a)-categoryOrder(b)||(a.id==null&&b.id==null?(b.year-a.year||preprintOrderKey(b).localeCompare(preprintOrderKey(a))):publicationOrderKey(b).localeCompare(publicationOrderKey(a)))||((b.id||0)-(a.id||0));
const sortPreprints=(a,b)=>Number(b.year)-Number(a.year)||Number(!a.arxiv&&!a.arxivPending)-Number(!b.arxiv&&!b.arxivPending)||preprintOrderKey(b).localeCompare(preprintOrderKey(a));
const pubs=[...D.papers.filter(p=>p.id!=null).sort(sortP),...D.papers.filter(p=>p.id==null).sort(sortPreprints)],edu=[...D.education].sort(sortP);
const topicOrder=["Graph Coloring","Domination","Structural Graph Theory","Competition Graphs","Other Combinatorics","Game Theory"];
const topics=['All',...topicOrder.filter(t=>pubs.some(p=>p.tags.includes(t)))];
const publicationStatuses = ['All', 'Published / accepted', 'Preprints / manuscripts', 'List of coauthors'];
const statusCodes = {all:'All', published:'Published / accepted', preprints:'Preprints / manuscripts', coauthors:'List of coauthors'};
let activeTopic='All',activeStatus='All',query='',activeYear=null,activeAuthor=null,activePaper=null;
const initializedPages = new Set();
let coauthorRows;
// Link coauthors only when their own personal homepage is known.
function authors(p,linked=true){const names=p.authors.map(n=>n==='Boram Park'?`<strong>${esc(n)}</strong>`:(!linked||!D.profiles[n])?esc(n):`<a class="coauthor" href="${esc(D.profiles[n])}" target="_blank" rel="noopener noreferrer" title="${esc('Homepage: '+n)}">${esc(n)}</a>`);return names.length<2?names.join(''):names.length===2?names.join(' and '):names.slice(0,-1).join(', ')+', and '+names.at(-1)}
function meta(p) {
 if (p.id === null && p.arxivPending) return `Preprint (submitted to arXiv, ${p.year}; announcement pending).`;
 if (p.id === null && p.venue === 'arXiv preprint') return `arXiv:${esc(p.arxiv)} (${p.year}).`;
 if (p.id === null && p.venue === 'Manuscript') return `Manuscript (${p.year}).`;
 return `<i>${esc(p.venue)}</i>${p.detail?', '+esc(p.detail.replace(/(?<=\d)-(?=\d)/g,'–')):''} (${p.year}).`;
}
function citation(p){return `${authors(p,false)}. ${esc(p.title)}. ${meta(p)}`}
function paperLinks(p){let l=[];if(p.arxiv)l.push(ext('https://arxiv.org/abs/'+p.arxiv,'arXiv'));if(p.doi)l.push(ext('https://doi.org/'+p.doi,'Journal / DOI'));if(p.url)l.push(ext(p.url,'Article'));if(!p.doi&&!p.url&&p.id)l.push(ext('https://scholar.google.com/scholar?q='+encodeURIComponent('"'+p.title+'"'),'Find article'));return l.join('')}
function paperUrl(p){return '/publications.html?paper='+encodeURIComponent(p.key);}
function bibtex(p){
 const clean=v=>String(v??'').replace(/[&%#_]/g,m=>'\\'+m).replace(/–|—/g,'--');
 const fields=[['author',p.authors.join(' and ')],['title','{'+p.title+'}'],['year',p.year]];
 const conference=/\bWG 2020\b/.test(p.venue);
 if(p.id!=null){
  fields.push([conference?'booktitle':'journal',p.venue]);
  const m=(p.detail||'').match(/^(\d+)(?:\(([^)]+)\))?(?:,\s*(.+))?$/);
  if(m){fields.push(['volume',m[1]]);if(m[2])fields.push(['number',m[2]]);if(m[3])fields.push(['pages',m[3].replace(/(?<=\d)[-–](?=\d)/g,'--')]);}
  else if(p.detail)fields.push(['note',p.detail]);
 }else if(!p.arxiv)fields.push(['note',p.arxivPending?'Preprint submitted to arXiv':'Manuscript']);
 if(p.arxiv){fields.push(['eprint',p.arxiv],['archivePrefix','arXiv']);}
 if(p.doi)fields.push(['doi',p.doi]);
 if(p.url)fields.push(['url',p.url]);
 return '@'+(p.id==null?'misc':conference?'inproceedings':'article')+'{'+p.key+',\n'+fields.map(([k,v])=>'  '+k+' = {'+clean(v)+'}').join(',\n')+'\n}';
}
async function copyCitation(p,b){
 const value=bibtex(p);
 try{if(navigator.clipboard&&window.isSecureContext)await navigator.clipboard.writeText(value);else{const t=document.createElement('textarea');t.value=value;t.style.position='fixed';t.style.opacity='0';document.body.append(t);t.select();const ok=document.execCommand('copy');t.remove();if(!ok)throw Error('copy unavailable');}b.textContent='Copied!';setTimeout(()=>{if(b.isConnected)b.textContent='Copy BibTeX';},1800);}
 catch(e){window.prompt('Copy BibTeX:',value);}
}

function paperCard(p,isEdu=false){return `<article class="paper"><div class="paper-num">${p.id?'['+p.id+']':''}</div><div><h3 class="paper-title">${esc(p.title)}</h3>${p.title_ko?`<div class="muted" lang="ko">${esc(p.title_ko)}</div>`:''}<p class="paper-author">${authors(p)}</p>${!p.id&&p.venue==='arXiv preprint'&&p.arxiv?'':`<p class="paper-meta">${meta(p)}</p>`}${isEdu?(paperLinks(p)?`<div class="paper-links">${paperLinks(p)}</div>`:''):`<div class="paper-links">${paperLinks(p)}<button type="button" data-bib="${esc(p.key)}">Copy BibTeX</button></div>`}${isEdu?'':`<div class="paper-tags">${p.tags.map(t=>`<button type="button" class="tag" data-topic="${esc(t)}">${esc(t)}</button>`).join('')}</div>`}</div></article>`}
function grouped(ps,isEdu=false){let year=0;return ps.map(p=>{let h=p.year!==year?`<div class="yearhead">${p.year}</div>`:'';year=p.year;return h+paperCard(p,isEdu)}).join('')}
function render(){
 const q=query.toLowerCase().trim(),coauthorMode=activeStatus==='List of coauthors';
 const ps=pubs.filter(p=>(activePaper===null||p.key===activePaper)&&(activeAuthor===null||p.authors.includes(activeAuthor))&&(activeYear===null||p.year===activeYear)&&(activeTopic==='All'||p.tags.includes(activeTopic))&&(activeStatus==='All'||(activeStatus==='Published / accepted'?p.id!==null:p.id===null))&&(!q||[p.title,...p.authors,p.venue,p.detail,p.year,p.arxiv,p.doi,...p.tags].join(' ').toLowerCase().includes(q)));
 $('search-label').textContent=coauthorMode?'Search coauthors':'Search by title, author, journal, year, arXiv ID, or DOI';
 $('search').placeholder=coauthorMode?'Search coauthors…':'Search publications…';
 // Keep the controls themselves stable so keyboard focus survives filtering.
 if (!$('topics').childElementCount) $('topics').innerHTML=topics.map(t=>'<button type="button" class="chip" data-topic="'+esc(t)+'">'+esc(t)+'</button>').join('');
 if (!$('status').childElementCount) $('status').innerHTML=publicationStatuses.map(t=>'<button type="button" data-status="'+esc(t)+'">'+esc(t)+'</button>').join('');
 $('topics').querySelectorAll('[data-topic]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.topic===activeTopic)));
 $('status').querySelectorAll('[data-status]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.status===activeStatus)));
 $('topics').hidden=coauthorMode;
 if(coauthorMode){
  if (!coauthorRows) {
   const counts=new Map();for(const p of pubs.filter(p=>p.id!=null))for(const n of new Set(p.authors))if(n!=='Boram Park')counts.set(n,(counts.get(n)||0)+1);
   coauthorRows=[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0],'en'));
  }
  const rows=coauthorRows.filter(([n])=>!q||n.toLowerCase().includes(q));
  $('paper-list').innerHTML='<h2>List of coauthors</h2><p class="muted">Based on published and accepted mathematics papers only. Select a paper count to view joint publications.</p><ul class="coauthor-list">'+rows.map(([n,count])=>'<li>'+(D.profiles[n]?ext(D.profiles[n],n):esc(n))+' <button class="coauthor-count" type="button" data-author="'+esc(n)+'" aria-label="View '+count+' joint papers with '+esc(n)+'">('+count+')</button></li>').join('')+'</ul>'+(rows.length?'':'<p class="muted">No matching coauthors.</p>');
  return;
 }
 const notes=[activeYear===null?'':'Year: '+activeYear,activeAuthor===null?'':'Coauthor: '+esc(activeAuthor),activePaper===null?'':'Selected paper'].filter(Boolean);
 const result=[['Published / accepted',ps.filter(p=>p.id!=null)],['Preprints / manuscripts',ps.filter(p=>p.id==null)]].filter(([,items])=>items.length).map(([heading,items])=>'<h2>'+heading+'</h2>'+grouped(items)).join('');
 $('paper-list').innerHTML=(notes.length?'<div class="year-filter-note">'+notes.join(' · ')+' <button type="button" id="clear-selection">Clear selection</button></div>':'')+(result||'<p class="muted">No matching publications. Try another topic or search term.</p>');
}
function resetPublicationFilters() {
 activeTopic='All';activeStatus='All';query='';activeYear=null;activeAuthor=null;activePaper=null;
 $('search').value='';
}

// The URL records the existing filter state. Reload and history navigation use
// this same representation, regardless of which document was opened first.
function publicationUrl() {
 const params = new URLSearchParams();
 if (activeYear !== null) params.set('year', String(activeYear));
 if (activePaper !== null) params.set('paper', activePaper);
 if (activeAuthor !== null) params.set('author', activeAuthor);
 if (activeTopic !== 'All') params.set('topic', activeTopic);
 const defaultStatus = activeYear !== null || activeAuthor !== null ? 'Published / accepted' : 'All';
 if (activeStatus !== defaultStatus) params.set('status', Object.keys(statusCodes).find(code=>statusCodes[code]===activeStatus));
 if (query) params.set('q', query);
 const search = params.toString();
 return '/publications.html' + (search ? '?' + search : '');
}

let searchUrlTimer;
function syncPublicationUrl() {
 clearTimeout(searchUrlTimer);
 searchUrlTimer=undefined;
 const next=publicationUrl();
 if (location.pathname+location.search+location.hash!==next) history.replaceState(null, '', next);
}
function commitPublicationFilters() {
 render();
 syncPublicationUrl();
}

$('search').addEventListener('input',e=>{
 query=e.target.value;
 render();
 // Avoid a history API call for every keystroke, especially during IME input.
 clearTimeout(searchUrlTimer);
 searchUrlTimer=setTimeout(syncPublicationUrl,350);
});
$('search').addEventListener('change',syncPublicationUrl);
document.addEventListener('click',()=>{if(searchUrlTimer!==undefined)syncPublicationUrl();},true);
$('publications').addEventListener('click',e=>{
 const bib=e.target.closest('[data-bib]');if(bib){const p=pubs.find(p=>p.key===bib.dataset.bib);if(p)copyCitation(p,bib);return;}
 const author=e.target.closest('[data-author]');if(author){resetPublicationFilters();activeAuthor=author.dataset.author;activeStatus='Published / accepted';commitPublicationFilters();return;}
 if(e.target.closest('#reset-publications')){resetPublicationFilters();commitPublicationFilters();return;}
 if(e.target.closest('#clear-selection')){activeYear=null;activeAuthor=null;activePaper=null;commitPublicationFilters();return;}
 const b=e.target.closest('button[data-topic],button[data-status]');if(!b)return;
 if(b.dataset.status==='All'||b.dataset.topic==='All'){resetPublicationFilters();commitPublicationFilters();window.scrollTo({top:0,behavior:'instant'});return;}
 // Status tabs start a fresh list, including a click on the already active tab.
 // A specific topic narrows the current list and keeps its other filters.
 if (b.dataset.status) {
  resetPublicationFilters();
  activeStatus = b.dataset.status;
 } else if (b.dataset.topic) {
  activeTopic = b.dataset.topic;
 }
 commitPublicationFilters();if(b.classList.contains('tag'))$('topics').scrollIntoView({behavior:'smooth',block:'start'});
});

function openPublicationSelection(year=null){
 resetPublicationFilters();
 if (year !== null) { activeStatus='Published / accepted';activeYear=Number(year); }
 history.pushState(null,'',publicationUrl());
 restoreLocation();
 window.scrollTo({top:0,behavior:'instant'});
}
function renderHomeResearch(){
 $('research-profiles').innerHTML=profilesHtml(D.links);
 const published=pubs.filter(p=>p.id!=null),counts=new Map();
 for(const p of published)counts.set(p.year,(counts.get(p.year)||0)+1);
 if (!counts.size) { $('publication-timeline').textContent='';return; }
 const start=Math.min(...counts.keys()),end=Math.max(...counts.keys()),max=Math.max(...counts.values());
 const years=Array.from({length:end-start+1},(_,i)=>start+i);
 $('publication-timeline').innerHTML='<div class="timeline-bars" style="grid-template-columns:repeat('+years.length+',minmax(36px,1fr))">'+years.map(y=>{const n=counts.get(y)||0;return '<button type="button" class="timeline-year" data-year="'+y+'" '+(n===0?'disabled ':'')+'aria-label="'+y+': '+n+' published or accepted mathematics papers"><span class="bar-area"><span class="bar-count">'+n+'</span><span class="bar" style="height:'+Math.round(n/max*88)+'px;'+(n===0?'visibility:hidden':'')+'"></span></span><span class="year-label">'+y+'</span></button>';}).join('')+'</div>';
 $('publication-timeline').addEventListener('click',e=>{const b=e.target.closest('[data-year]');if(b&&!b.disabled)openPublicationSelection(Number(b.dataset.year));});
}

function profilesHtml(links) {
 return links.map(({ label, url }) =>
  `<a class="profile" href="${esc(url)}" target="_blank" rel="noopener noreferrer">` +
  `${esc(label)}<span class="external" aria-hidden="true">↗</span></a>`
 ).join('');
}

const peopleByKey = new Map(D.people.map(person => [person.key, person]));
const institutionsByKey = new Map(D.institutions.map(institution => [institution.key, institution]));

function studentList(records, recordType) {
 const items = records.map(record => {
  const person = peopleByKey.get(record.personKey);
  const period = formatPeriod(record.startDate, record.endDate);
  const note = record.note ? `<span class="student-note">${esc(record.note)}</span>` : '';
  return `<li data-person="${esc(person.key)}" data-${recordType}="${esc(record.key)}">` +
   `<span class="name">${esc(person.name)}</span>` +
   `<span class="date">${esc(period)}</span>${note}</li>`;
 });
 return '<ul class="compact-list">' + items.join('') + '</ul>';
}

function alumniList(records, institutionKey) {
 const items = records.map(record => {
  const person = peopleByKey.get(record.personKey);
  const graduationDate = formatPartialDate(record.endDate);
  const degree = degreeLabel(record.degree) + (graduationDate ? ', ' + graduationDate : '');
  const thesis = record.thesisUrl
   ? ext(record.thesisUrl, record.thesisTitle || 'Thesis')
   : esc(record.thesisTitle);
  return `<li data-person="${esc(person.key)}" data-enrollment="${esc(record.key)}">` +
   `<span class="name">${esc(person.name)}</span>` +
   `<span class="date">${esc(degree)}</span><span class="thesis">${thesis}</span></li>`;
 });
 return `<ul class="compact-list alumni-list" data-institution="${esc(institutionKey)}">` +
  items.join('') + '</ul>';
}

function renderAlumni() {
 const groups = D.institutions.map(institution => ({
  institution,
  records: D.enrollments.filter(record =>
   record.status === 'graduated' && record.institutionKey === institution.key
  )
 })).filter(group => group.records.length > 0);

 // Keep the first heading in its existing position to preserve today's layout.
 $('alumni-section').hidden = groups.length === 0;
 $('alumni-institution').textContent = groups[0]?.institution.name || '';
 $('alumni').innerHTML = groups.map(({ institution, records }, index) => {
  const heading = index === 0 ? '' :
   `<p class="compact-note muted">${esc(institution.name)}</p>`;
  return heading + alumniList(records, institution.key);
 }).join('');
}

function renderEducation() {
 $('education-research').innerHTML = edu.map(p => paperCard(p, true)).join('');
 $('education-activities').innerHTML = listRecords(newestProfileRecords(D.educationActivities));
 $('student-institution').textContent = institutionsByKey.get(D.studentInstitutionKey).name;

 const currentEnrollments = D.enrollments.filter(record =>
  record.status === 'current' && record.institutionKey === D.studentInstitutionKey
 );
 for (const degree of ['masters', 'doctoral']) {
  $(degree).innerHTML = studentList(
   currentEnrollments.filter(record => record.degree === degree), 'enrollment'
  );
 }
 const activeMemberships = D.projectMemberships.filter(record =>
  record.status === 'active' && record.institutionKey === D.studentInstitutionKey
 );
 $('project-members').innerHTML = studentList(activeMemberships, 'membership');
 renderAlumni();

 $('textbooks').innerHTML = D.textbooks.map(({ label, url }) => ext(url, label)).join('');
}

function listRecords(records) {
 const items = records.map(record => {
  const description = record.url ? ext(record.url, record.description) : esc(record.description);
  const details = record.details?.length
   ? '<ul class="appointment-sublist">' + record.details.map(detail =>
    `<li><span>${esc(detail.description)}</span> ` +
    `<span class="appointment-subdate">(${esc(detail.date)})</span></li>`
   ).join('') + '</ul>'
   : '';
  return `<li><span class="date">${esc(record.date)}</span>` +
   `<div>${description}${details}</div></li>`;
 });
 return '<ul class="record-list academic-list">' + items.join('') + '</ul>';
}

const appointmentSection = ['Academic Appointments', newestProfileRecords(D.positions)];
const degreeSection = ['Education', newestProfileRecords(D.degrees)];
const awardSection = ['Awards and Honors', newestProfileRecords(D.awards)];
const serviceSection = ['Academic and Professional Service', newestProfileRecords(D.editorial, D.service)];
const organizedSection = ['Conferences, Workshops and Seminars Organized',
 organizedProfileRecords(D.seminarSeries, D.conferences, D.miniWorkshops)];

const profileSections = [appointmentSection, degreeSection, awardSection, serviceSection, organizedSection];
const cvProfileSections = [
 ['Education', oldestCVRecords(D.degrees)],
 ['Academic Appointments', oldestCVRecords(D.positions).map(r => r.details ? {...r, details:oldestCVRecords(r.details)} : r)],
 ['Awards and Honors', oldestCVRecords(D.awards)],
 ['Academic and Professional Service', oldestCVRecords(D.editorial, D.service)]
];
const cvOrganizedSection = ['Conferences, Workshops and Seminars Organized',
 oldestCVRecords(D.seminarSeries, D.conferences, D.miniWorkshops)];
const cvPaperDate = p => p.id == null ? preprintOrderKey(p) : publicationOrderKey(p);
const cvPapers = records => [...records].sort((a,b) => cvPaperDate(a).localeCompare(cvPaperDate(b)) || (a.id||0)-(b.id||0));

function sectionsHtml(sections) {
 return sections.map(([heading, records]) =>
  `<div class="section"><h2>${esc(heading)}</h2>${listRecords(records)}</div>`
 ).join('');
}

function renderProfile() {
 $('academic-profile-sections').innerHTML = sectionsHtml(profileSections);
}
const cvModes = Object.freeze({
 full: 'Curriculum Vitae',
 'full-without-talks': 'Curriculum Vitae (without Talks)',
 short: 'Curriculum Vitae'
});
let cvVersion = 'full';
const shortIds = new Set(D.shortPublicationIds);
const researchHtml=`<div class="section"><h2>Research Interests</h2><p>Graph coloring, domination, connectivity, structural graph theory, competition graphs, game theory, algebraic combinatorics, and mathematics education.</p></div>`;
function educationPublicationsHtml() {
 const textbooks = D.textbooks.map(({ label, url }) => ext(url, label)).join(', ');
 const papers = cvPapers(edu).map(p => '<li>' + citation(p) + '</li>').join('');
 return '<div class="section cvpub cv-education-publications">' +
  '<h2>Publications in Mathematics Education</h2><ul class="cv-education-items">' +
  '<li>High school mathematics textbooks for the 2022 revised national curriculum, ' +
  'Jihaksa (지학사): ' + textbooks + '.</li>' + papers + '</ul></div>';
}

function educationActivitiesHtml() {
 return sectionsHtml([['Activities in Mathematics Education', oldestCVRecords(D.educationActivities)]]);
}
function talksHtml() {
 const talks = oldestCVRecords(D.talks).map(record =>
  `<li><span class="date">${esc(record.date)}</span><div>` +
  `<span class="talk-title">${esc(record.title)}</span><br>` +
  `${esc(presentationEvent(record))}</div></li>`
 ).join('');
 return '<div class="section cv-talks"><h2>Presentations</h2>' +
  '<ul class="record-list academic-list">' + talks + '</ul></div>';
}
function publicationList(papers, numbered = false) {
 const items = papers.map(paper => {
  const number = numbered && paper.id ? ` value="${paper.id}"` : '';
  return `<li${number}>${citation(paper)}</li>`;
 });
 return '<ol>' + items.join('') + '</ol>';
}

function mathematicsPublicationsHtml(version) {
 if (version === 'short') {
  return publicationList(cvPapers(pubs.filter(paper => shortIds.has(paper.id))));
 }
 return '<h3>Published and Accepted</h3>' +
  publicationList(cvPapers(pubs.filter(paper => paper.id !== null)), true) +
  '<h3>Preprints and Manuscripts</h3>' +
  publicationList(cvPapers(pubs.filter(paper => paper.id === null)));
}

// Full variants share every activity except the optional Presentations section.
function cvActivitiesHtml(version) {
 if (version === 'short') return '';
 const organized = sectionsHtml([cvOrganizedSection]);
 return organized + (version === 'full' ? talksHtml() : '');
}

function renderPrintCV() {
 const printContent = $('cv-print-content');
 const heading = cvVersion === 'short'
  ? 'Selected Publications in Mathematics'
  : 'Publications in Mathematics';
 printContent.innerHTML = $('cv-sections').innerHTML +
  `<div class="section cvpub"><h2>${heading}</h2>` +
  mathematicsPublicationsHtml(cvVersion) + '</div>' +
  educationPublicationsHtml() + educationActivitiesHtml() + cvActivitiesHtml(cvVersion);

}

function renderCV(version) {
 if (!Object.hasOwn(cvModes, version)) throw new Error('Unknown CV format: ' + version);
 initializedPages.add('cv');
 cvVersion = version;
 const isShort = version === 'short';
 $('cv-print-kind').textContent = cvModes[version];
 const sections = [...cvProfileSections];
 if (!isShort) sections.push(['Research Grants and Fellowships', oldestCVRecords(D.grants)]);
 $('cv-sections').innerHTML = researchHtml + sectionsHtml(sections);
 const heading = isShort ? 'Selected Publications in Mathematics' : 'Publications in Mathematics';
 $('cv-papers').innerHTML = `<div class="section"><h2>${heading}</h2>` +
  mathematicsPublicationsHtml(version) + '</div>' + educationPublicationsHtml() + educationActivitiesHtml();
 $('cv-tail').innerHTML = cvActivitiesHtml(version);

 $('cv-print-ai-note').hidden = !isShort;
 $('cv').classList.toggle('short-cv', isShort);
 renderPrintCV();
}
// Preserve the selected mode for browser printing after the dialog closes.
// Every explicit print action rebuilds the complete CV so modes cannot leak.
function printCV(version){renderCV(version);window.print();}
$('full-cv').addEventListener('click',()=>printCV('full'));
$('full-cv-without-talks').addEventListener('click',()=>printCV('full-without-talks'));
$('short-cv').addEventListener('click',()=>printCV('short'));

const pagePaths={home:'/',publications:'/publications.html',profile:'/profile.html',education:'/education.html',cv:'/cv.html'};
function resolveRoute() {
 const hash=location.hash.slice(1),pathPage=Object.keys(pagePaths).find(k=>pagePaths[k]===location.pathname)||'home';
 const publishedAnchor=/^published-\d{4}$/.test(hash) && (pathPage==='home'||pathPage==='publications');
 const requested=publishedAnchor?'publications':hash&&hash!=='main'?hash:pathPage;
 const p=requested==='mathematics-education'?'education':requested==='people'?'profile':requested==='teaching'?'education':(Object.hasOwn(pagePaths,requested)?requested:pathPage);
 return {p, requested, hash};
}
function route(){
 const wasCV=!$('cv').hidden,{p,requested,hash}=resolveRoute();
 // Render only the requested page. Full CV is also prepared by beforeprint.
 if (p==='publications') render();
 if (p==='cv'&&(!wasCV||!initializedPages.has(p))) renderCV('full');
 if (!initializedPages.has(p)) {
  if (p==='home') renderHomeResearch();
  if (p==='profile') renderProfile();
  if (p==='education') renderEducation();
  initializedPages.add(p);
 }
 document.querySelectorAll('.page').forEach(el=>el.hidden=el.id!==p);
 document.querySelectorAll('nav a').forEach(a=>a.getAttribute('href')===pagePaths[p]?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current'));
 if(requested==='mathematics-education')requestAnimationFrame(()=>$('mathematics-education').scrollIntoView());else if(hash!=='main')window.scrollTo(0,0);
}
function initPublicationUrl(){
 resetPublicationFilters();
 if (resolveRoute().p !== 'publications') return;
 const params=new URLSearchParams(location.search),paper=params.get('paper'),anchor=location.hash.match(/^#published-(\d{4})$/),y=params.get('year')||params.get('jump')||(anchor?anchor[1]:null);
 if (paper) activePaper=paper;
 else if(y&&/^[1-9]\d{3}$/.test(y)){activeYear=Number(y);activeStatus='Published / accepted';}
 if(params.get('author')){activeAuthor=params.get('author');activeStatus='Published / accepted';}
 if(topics.includes(params.get('topic')))activeTopic=params.get('topic');
 if(Object.hasOwn(statusCodes,params.get('status')))activeStatus=statusCodes[params.get('status')];
 query=params.get('q')||'';
 $('search').value=query;
 const next=publicationUrl()+(location.hash==='#main'?'#main':'');
 if(location.pathname+location.search+location.hash!==next)history.replaceState(null,'',next);
}
function restoreLocation(){clearTimeout(searchUrlTimer);searchUrlTimer=undefined;initPublicationUrl();route();}

const statsDialog=$('visitor-stats-dialog');
function statsTable(rows,label){return '<div class="visitor-scroll"><table class="visitor-table"><thead><tr><th scope="col">'+label+'</th><th scope="col">Views</th></tr></thead><tbody>'+rows.map(([period,count])=>'<tr><td>'+period+'</td><td>'+count.toLocaleString('en-US')+'</td></tr>').join('')+'</tbody></table></div>'}
async function openVisitorStats(){
 statsDialog.showModal();
 $('visitor-stats-content').textContent='Loading statistics…';
 try{
  const response=await fetch('https://hitscounter.dev/api/history?url=https%3A%2F%2Fborampark.com%2F',{cache:'no-store'});
  if(!response.ok)throw new Error('Statistics unavailable');
  const data=await response.json();
  if(!Array.isArray(data.history))throw new Error('Invalid statistics');
  const months=new Map(),years=new Map();
  for(const row of data.history){
   const date=String(row.hit_date||'').slice(0,10),count=Number(row.hit_count);
   if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(count)||count<0)continue;
   const month=date.slice(0,7),year=date.slice(0,4);
   months.set(month,(months.get(month)||0)+count);
   years.set(year,(years.get(year)||0)+count);
  }
  const parts=Object.fromEntries(new Intl.DateTimeFormat('en-US',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date()).map(p=>[p.type,p.value]));
  const today=parts.year+'-'+parts.month+'-'+parts.day;
  const todayCount=data.history.filter(r=>String(r.hit_date||'').slice(0,10)===today).reduce((n,r)=>n+(Number(r.hit_count)||0),0);
  const total=Number(data.total_hits)||0;
  $('visitor-stats-content').innerHTML='<div class="visitor-summary"><div>Today (KST)<strong>'+todayCount.toLocaleString('en-US')+'</strong></div><div>Total<strong>'+total.toLocaleString('en-US')+'</strong></div></div><h3>Monthly views</h3>'+(months.size?statsTable([...months].sort((a,b)=>b[0].localeCompare(a[0])),'Month'):'<p>No monthly data yet.</p>')+'<h3>Yearly views</h3>'+(years.size?statsTable([...years].sort((a,b)=>b[0].localeCompare(a[0])),'Year'):'<p>No yearly data yet.</p>');
 }catch(error){$('visitor-stats-content').textContent='Statistics could not be loaded. Please use the daily history link below.'}
}
$('visitor-stats-open').addEventListener('click',openVisitorStats);
$('visitor-stats-close').addEventListener('click',()=>statsDialog.close());
statsDialog.addEventListener('click',e=>{if(e.target===statsDialog)statsDialog.close()});
$('back-top').addEventListener('click',e=>{e.preventDefault();window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});});
window.addEventListener('beforeprint',()=>{if(!initializedPages.has('cv'))renderCV('full');});
window.addEventListener('popstate',restoreLocation);
window.addEventListener('hashchange',()=>{if(location.hash!=='#main')restoreLocation();});
restoreLocation();

// Enable the homepage stream only on the production home route.
function isAnalyticsHome() {
 return location.hostname === 'borampark.com'
  && (location.pathname === '/' || location.pathname === '/index.html')
  && resolveRoute().p === 'home';
}
if (isAnalyticsHome()) {
 const measurementId = 'G-7NYE50F3HP';
 // The timeline can open Publications without unloading this document.
 Object.defineProperty(window, 'ga-disable-' + measurementId, {get: () => !isAnalyticsHome()});
 window.dataLayer = window.dataLayer || [];
 function queueGoogleTag() { window.dataLayer.push(arguments); }
 queueGoogleTag('js', new Date());
 queueGoogleTag('config', measurementId, {allow_google_signals: false, allow_ad_personalization_signals: false});
 const tag = document.createElement('script');
 tag.async = true;
 tag.src = 'https://www.googletagmanager.com/gtag/js?id=' + measurementId;
 document.head.appendChild(tag);
}
