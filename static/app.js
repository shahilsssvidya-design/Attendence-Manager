/* Attendance Manager frontend. Vanilla JS + Flask REST API, no frontend build tools needed. */
const state = {
  user: window.CAMPUS_USER, page: (location.hash || '#dashboard').slice(1),
  subjects: [], timetable: [], announcements: [], events: [],
  assignments: [], attendance: [], tasks: [], students: [], stats: {}, adminRecords: {assignments:[],attendance:[],tasks:[]},
  filter: 'all', day: new Intl.DateTimeFormat('en-US', {weekday:'long'}).format(new Date())
};
const isAdmin = state.user.role === 'admin';
const icons = {
  home:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 3v18M3 9h18"/>',
  dashboard:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  calendar:'<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  book:'<path d="M12 7v14m0-14C9 5 6 5 2.5 5v14c4 0 7.5 0 9.5 2 2-2 5.5-2 9.5-2V5C18 5 15 5 12 7Z"/>',
  clipboard:'<rect x="5" y="4" width="14" height="17" rx="2"/><rect x="9" y="2" width="6" height="5" rx="1"/><path d="M9 12h6m-6 4h6"/>',
  attendance:'<path d="M4 18V9m5 9V4m5 14v-7m5 7V6"/><path d="M2 21h20"/>',
  announcement:'<path d="M3 11h4l12-6v14L7 13H3zM7 13v7h4v-5"/>',
  events:'<path d="M8 3v3m8-3v3M3 10h18M5 5h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2Z"/><path d="m12 13 1 2.2 2.5.3-1.8 1.7.4 2.5-2.1-1.2-2.1 1.2.4-2.5-1.8-1.7 2.5-.3Z"/>',
  tasks:'<path d="m4 12 4 4 5-6"/><path d="M12 5h7a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h7"/>',
  user:'<circle cx="12" cy="8" r="4"/><path d="M4 21v-2a8 8 0 0 1 16 0v2"/>',
  users:'<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  add:'<path d="M12 5v14M5 12h14"/>',
  trash:'<path d="M3 6h18M8 6V4h8v2m3 0-1 15H6L5 6m5 4v8m4-8v8"/>',
  edit:'<path d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L9 17l-4 1 1-4z"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  arrow:'<path d="M5 12h14m-6-6 6 6-6 6"/>',
  sparkles:'<path d="m12 3 1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9zM19 19l1 2 1-2-1-2z"/>',
  location:'<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  check:'<path d="m5 12 4 4L19 6"/>',
};
function icon(name, size=18){return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${icons[name]||icons.dashboard}</svg>`;}
function esc(value){return String(value??'').replace(/[&<>"']/g, c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
function fmtDate(v){if(!v)return 'No deadline';const d=new Date(String(v).slice(0,10)+'T00:00:00');return isNaN(d)?'—':d.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'});}
function fmtTime(v){if(!v)return '—';const d=new Date(`2000-01-01T${String(v).slice(0,5)}`);return isNaN(d)?String(v):d.toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'});}
function fmtEventDate(v){if(!v)return '—';const d=new Date(v);return isNaN(d)?'—':d.toLocaleDateString('en-IN',{day:'numeric',month:'short',year:'numeric'})+' · '+d.toLocaleTimeString('en-IN',{hour:'numeric',minute:'2-digit'});}
function initials(name){return String(name||'CC').trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();}
function today(){return dateOffset(0);}
function dateOffset(n){const d=new Date();d.setDate(d.getDate()+n);return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;}
function percent(a,t){return t?Math.round(a/t*100):0;}
function empty(message, symbol='book'){return `<div class="empty"><div class="empty-icon">${icon(symbol,22)}</div>${esc(message)}</div>`;}
function mark(text, index=0){return `<div class="subject-mark ${['','green','orange','purple'][index%4]}">${esc((text||'?').slice(0,3).toUpperCase())}</div>`;}
function heading(title, description, action=''){return `<div class="page-heading"><div><span class="eyebrow">ATTENDANCE MANAGER / ${esc(title.toUpperCase())}</span><h1>${esc(title)}</h1><p>${esc(description)}</p></div>${action}</div>`;}
function panel(title, content, extra='', subtitle=''){return `<section class="panel"><div class="panel-header"><div><h3 class="panel-title">${esc(title)}</h3>${subtitle?`<div class="panel-subtitle">${esc(subtitle)}</div>`:''}</div>${extra}</div>${content}</section>`;}
function actionButton(label, kind, style='primary'){return `<button type="button" class="btn ${style}" data-action="${esc(kind)}">${icon('add',15)} ${esc(label)}</button>`;}
function shortText(s,n=100){return String(s||'').length>n?String(s).slice(0,n)+'…':String(s||'');}
function editBtn(type,id){return `<button class="icon-action" title="Edit" aria-label="Edit" data-edit="${esc(type)}" data-id="${Number(id)}">${icon('edit',14)}</button>`;}
function removeBtn(type,id){return `<button class="icon-action" title="Delete" aria-label="Delete" data-delete="${esc(type)}" data-id="${Number(id)}">${icon('trash',14)}</button>`;}
function badge(text,kind=''){return `<span class="badge ${kind}">${esc(text)}</span>`;}
function sectionLink(name,label='View all'){return `<button class="text-button" data-nav="${name}">${label} →</button>`;}
function welcome(){const hour=new Date().getHours();return hour<12?'Good morning':hour<17?'Good afternoon':'Good evening';}
const navItems = isAdmin ? [
  ['dashboard','Dashboard','dashboard'],['timetable','Timetable','calendar'],['records','Academic records','clipboard'],['announcements','Announcements','announcement'],['events','Campus events','events'],['subjects','Subjects','book'],['students','Students','users'],['profile','My profile','user']
] : [
  ['dashboard','Dashboard','dashboard'],['timetable','Timetable','calendar'],['assignments','Assignments','clipboard'],['attendance','Attendance','attendance'],['announcements','Announcements','announcement'],['events','Campus events','events'],['tasks','Tasks & reminders','tasks'],['profile','My profile','user']
];
async function request(url, method='GET', data=undefined){
  const res = await fetch(url,{method, headers:{'Content-Type':'application/json','X-CSRF-Token':document.querySelector('meta[name="csrf-token"]').content}, body:data===undefined?undefined:JSON.stringify(data)});
  let result={};try{result=await res.json();}catch{}
  if(!res.ok){if(res.status===401){location.assign('/login');}throw new Error(result.error||'Something went wrong.');}
  return result;
}
async function loadData(){
  const names=['subjects','timetable','announcements','events'];
  if(isAdmin){names.push('admin/students','admin/stats','admin/records');}
  else{names.push('assignments','attendance','tasks');}
  const values=await Promise.all(names.map(n=>request('/api/'+n)));
  names.forEach((name,i)=>{state[name==='admin/students'?'students':name==='admin/stats'?'stats':name==='admin/records'?'adminRecords':name]=values[i];});
}
function buildNav(){
  document.getElementById('mainNav').innerHTML=navItems.map(([key,title,sym])=>`<button class="nav-item ${state.page===key?'active':''}" data-nav="${key}">${icon(sym)}<span>${esc(title)}</span></button>`).join('');
  document.getElementById('crumb').textContent=navItems.find(x=>x[0]===state.page)?.[1]||'Dashboard';
}
function navigate(page){if(!navItems.some(n=>n[0]===page))page='dashboard';state.page=page;location.hash=page;buildNav();render();document.getElementById('sidebar').classList.remove('open');document.getElementById('sidebarOverlay').classList.remove('show');window.scrollTo(0,0);}
function statCard(label,value,detail,sym='book',tone=''){
 return `<div class="stat-card"><div class="stat-top"><div class="stat-name">${esc(label)}</div><div class="stat-icon ${tone}">${icon(sym,19)}</div></div><span class="stat-value">${esc(value)}</span><div class="stat-detail">${esc(detail)}</div></div>`;
}
function studentHome(){
 const pending=state.assignments.filter(a=>!a.done),done=state.assignments.filter(a=>a.done);
 const taskPending=state.tasks.filter(t=>!t.done);
 const att=state.attendance.reduce((x,a)=>({attended:x.attended+a.attended,total:x.total+a.total}),{attended:0,total:0});
 const upcoming=state.timetable.filter(x=>x.day===state.day);
 const dueSoon=taskPending.filter(x=>x.due_date&&x.due_date<=dateOffset(3)).length+pending.filter(x=>x.due_date<=dateOffset(3)).length;
 const classRows=upcoming.slice(0,4).map((x,i)=>`<div class="list-row"><div class="list-left">${mark(x.code,i)}<div><div class="list-title">${esc(x.subject)}</div><div class="list-sub">${esc(x.room||'Room not set')}</div></div></div><div class="list-right"><div class="list-time">${fmtTime(x.start_time)}</div><div class="list-date">${esc(x.end_time)}</div></div></div>`).join('');
 const assignmentRows=pending.slice(0,4).map((a,i)=>`<div class="list-row"><div class="list-left">${mark(a.code,i)}<div><div class="list-title">${esc(a.title)}</div><div class="list-sub">${esc(a.subject)}</div></div></div><div class="list-right">${badge(a.due_date<today()?'Overdue':fmtDate(a.due_date),a.due_date<today()?'red':'')}</div></div>`).join('');
 const notes=state.announcements.slice(0,3).map(a=>`<div class="announce-mini ${a.priority==='important'?'important':''}"><h4>${esc(a.title)}</h4><p>${esc(shortText(a.body,150))}</p><small>${esc(fmtDate(a.created_at))}</small></div>`).join('');
 const countDue=dueSoon?`<div class="callout green">${icon('clock',16)} You have <b>${dueSoon} upcoming or overdue deadline${dueSoon>1?'s':''}</b> within the next 3 days. ${sectionLink('tasks','Open reminders')}</div>`:'';
 return `${heading('My dashboard','Your academic activity, at a glance.',badge('STUDENT WORKSPACE','green'))}
  <div class="welcome-card"><div><span class="eyebrow">✦ &nbsp; YOUR STUDENT WORKSPACE</span><h2>${welcome()}, ${esc(state.user.name.split(' ')[0])}! 👋</h2><p>Stay ahead of your schedule, keep track of your goals, and make every day at college count.</p></div><div class="welcome-illustration">📚</div></div>
  ${countDue}<div class="stats-grid">${statCard('Classes today',upcoming.length,'On your timetable','calendar')}${statCard('Pending assignments',pending.length,`${done.length} completed`,'clipboard','orange')}${statCard('Overall attendance',att.total?percent(att.attended,att.total)+'%':'—',att.total?`${att.attended} of ${att.total} classes attended`:'Add your attendance','attendance','green')}${statCard('Open reminders',taskPending.length,'Personal tasks to finish','tasks','purple')}</div>
  <div class="content-grid"><div class="stack">${panel('Today’s class schedule',classRows||empty('No classes scheduled for today.','calendar'),sectionLink('timetable'),state.day)}${panel('Upcoming assignments',assignmentRows||empty('No pending assignments. Add one to get started.','clipboard'),sectionLink('assignments'))}</div>
  <div class="stack">${panel('Latest announcements',notes||empty('No announcements yet.','announcement'),sectionLink('announcements'))}${panel('Quick actions',`<div class="overview-actions">${actionButton('New assignment','assignment','soft')}${actionButton('New reminder','task','soft')}</div><div class="callout green" style="margin:0">Your assignments and attendance are personal records. Official institutional data is not connected.</div>`)}</div></div>`;
}
function adminHome(){
 const list=state.announcements.slice(0,3).map(a=>`<div class="announce-mini ${a.priority==='important'?'important':''}"><h4>${esc(a.title)}</h4><p>${esc(shortText(a.body,130))}</p><small>${fmtDate(a.created_at)}</small></div>`).join('');
 const events=state.events.slice(0,4).map(e=>`<div class="list-row"><div class="list-left">${mark('EV')}<div><div class="list-title">${esc(e.title)}</div><div class="list-sub">${esc(e.location)}</div></div></div><span class="list-time">${fmtDate(e.starts_at)}</span></div>`).join('');
 return `${heading('Admin dashboard','Manage attendance and academic information from one place.',badge('ADMIN WORKSPACE','green'))}
 <div class="welcome-card"><div><span class="eyebrow">✦ &nbsp; ACADEMIC MANAGEMENT</span><h2>Welcome, ${esc(state.user.name.split(' ')[0])}.</h2><p>Publish notices, organize events, and keep student schedules up to date — all in one dashboard.</p></div><div class="welcome-illustration">⚙️</div></div>
 <div class="stats-grid">${statCard('Registered students',state.stats.students||0,'Student accounts','users')}${statCard('Active subjects',state.stats.subjects||0,'Available to students','book','green')}${statCard('Announcements',state.stats.announcements||0,'Published notices','announcement','orange')}${statCard('Campus events',state.stats.events||0,'Listed events','events','purple')}</div>
 <div class="content-grid"><div class="stack">${panel('Published announcements',list||empty('No announcements published.'),sectionLink('announcements'))}${panel('Campus events',events||empty('No events published.'),sectionLink('events'))}</div><div class="stack">${panel('Quick management',`<div class="overview-actions">${actionButton('Publish notice','announcement')}${actionButton('Add event','event','soft')}${actionButton('Add class','class','soft')}${actionButton('New subject','subject','soft')}${actionButton('Manage records','records','soft')}</div><div class="callout green" style="margin:0">Changes made here appear on registered students’ dashboards.</div>`)}${panel('Administrator reminder','<div class="callout" style="margin:0">This is a mini-project prototype. Only publish authorized, accurate information when used by real students.</div>')}</div></div>`;
}
function timetablePage(){
 const days=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
 const lessons=state.timetable.filter(t=>t.day===state.day);
 const content=lessons.map(t=>`<div class="schedule-item"><div><time>${fmtTime(t.start_time)}</time><small>${fmtTime(t.end_time)}</small></div><div class="schedule-vertical"></div><div><h4>${esc(t.subject)}</h4><p>${esc(t.code)} · ${esc(t.room||'Room not assigned')}</p></div>${isAdmin?`<div class="schedule-delete table-actions">${editBtn('class',t.id)}${removeBtn('timetable',t.id)}</div>`:''}</div>`).join('')||empty('Nothing scheduled for this day.','calendar');
 return `${heading('Class timetable','Plan your week with a clear daily class schedule.',isAdmin?actionButton('Add class','class'):badge('WEEKLY SCHEDULE'))}<div class="panel page-panel"><div class="toolbar"><h3>Weekly timetable</h3>${badge(state.timetable.length+' classes','green')}</div><div class="schedule-days">${days.map(d=>`<button class="day-btn ${d===state.day?'active':''}" data-day="${d}">${d.slice(0,3)}</button>`).join('')}</div>${content}</div>`;
}
function assignmentsPage(){
 let items=state.assignments;
 if(state.filter==='pending')items=items.filter(a=>!a.done);
 if(state.filter==='done')items=items.filter(a=>a.done);
 const tr=items.map(a=>`<tr><td><div class="task-line"><input class="task-check" type="checkbox" data-toggle="assignment" data-id="${a.id}" ${a.done?'checked':''} aria-label="Mark ${esc(a.title)} complete"><strong class="task-title ${a.done?'done':''}">${esc(a.title)}</strong></div>${a.description?`<div class="list-sub" style="padding-left:32px">${esc(shortText(a.description,85))}</div>`:''}</td><td>${esc(a.subject)}</td><td>${fmtDate(a.due_date)}</td><td>${a.done?badge('Completed','green'):badge(a.due_date<today()?'Overdue':'Pending',a.due_date<today()?'red':'orange')}</td><td><div class="table-actions">${removeBtn('assignments',a.id)}</div></td></tr>`).join('');
 const filters=`<div class="filter-pills">${[['all','All'],['pending','Pending'],['done','Completed']].map(([f,l])=>`<button class="filter-pill ${state.filter===f?'active':''}" data-filter="${f}">${l}</button>`).join('')}</div>`;
 return `${heading('Assignment manager','Keep your submissions organized and never miss a deadline.',actionButton('New assignment','assignment'))}<section class="panel page-panel"><div class="toolbar"><h3>My assignments <span class="muted">(${items.length})</span></h3>${filters}</div><div class="table-wrap"><table class="data-table"><thead><tr><th>Assignment</th><th>Subject</th><th>Due date</th><th>Status</th><th></th></tr></thead><tbody>${tr||`<tr><td colspan="5">${empty('No assignments in this category.','clipboard')}</td></tr>`}</tbody></table></div></section>`;
}
function attendancePage(){
 const overall=state.attendance.reduce((a,x)=>({attended:a.attended+x.attended,total:a.total+x.total}),{attended:0,total:0});
 const content=state.attendance.map((a,i)=>{const pct=percent(a.attended,a.total);return `<div class="attendance-card"><div class="attendance-meta">${mark(a.code,i)}<div><div class="list-title">${esc(a.subject)}</div><div class="list-sub">${esc(a.code)} · ${a.total?`${pct}% attendance`:'Not recorded yet'}</div><div class="progress-track attendance-progress"><div class="progress-fill ${pct<75?'low':''}" style="width:${pct}%"></div></div></div></div><div class="attendance-controls"><div><label for="a-${a.subject_id}">Attended</label><input type="number" id="a-${a.subject_id}" min="0" max="10000" value="${a.attended}" data-attended="${a.subject_id}"></div><div><label for="t-${a.subject_id}">Total classes</label><input type="number" id="t-${a.subject_id}" min="0" max="10000" value="${a.total}" data-total="${a.subject_id}"></div></div><button type="button" class="btn soft sm" data-save-attendance="${a.subject_id}">Save</button></div>`;}).join('')||empty('Ask the admin to add subjects first.','book');
 return `${heading('Attendance tracker','Record your classes attended and monitor your progress.',badge('MANUAL TRACKING'))}<div class="stats-grid">${statCard('Overall attendance',overall.total?percent(overall.attended,overall.total)+'%':'—','Across recorded subjects','attendance','green')}${statCard('Classes attended',overall.attended,'Manually entered','check')}${statCard('Total classes',overall.total,'Manually entered','calendar')}${statCard('Subjects',state.attendance.length,'Available for tracking','book','purple')}</div><div class="callout">Attendance is entered manually by you. It is <b>not synced with the college’s official records.</b></div><section class="panel page-panel"><div class="panel-header"><h3 class="panel-title">Subject-wise attendance</h3>${badge('75% commonly used as a reference','gray')}</div>${content}</section>`;
}
function announcementsPage(){
 const content=state.announcements.map(a=>`<article class="information-card"><div class="info-top">${badge(a.priority==='important'?'Important':'General',a.priority==='important'?'orange':'green')}${isAdmin?`<div class="table-actions">${editBtn('announcement',a.id)}${removeBtn('announcements',a.id)}</div>`:''}</div><h3>${esc(a.title)}</h3><p>${esc(a.body)}</p><div class="info-bottom"><span>Published ${fmtDate(a.created_at)}</span><span>By ${esc(a.author||'Admin')}</span></div></article>`).join('')||empty('No announcements have been published yet.','announcement');
 return `${heading('Campus announcements','Important notices and updates, all in one place.',isAdmin?actionButton('Publish announcement','announcement'):badge('CAMPUS UPDATES'))}<section class="panel page-panel"><div class="toolbar"><h3>Announcements</h3>${badge(state.announcements.length+' published')}</div><div class="announce-grid">${content}</div></section>`;
}
function eventsPage(){
 const content=state.events.map(e=>{const dt=new Date(e.starts_at);return `<article class="information-card"><div class="info-top"><span class="badge green">Campus event</span>${isAdmin?`<div class="table-actions">${editBtn('event',e.id)}${removeBtn('events',e.id)}</div>`:''}</div><div class="event-info"><div class="event-date-badge"><strong>${isNaN(dt)?'—':dt.getDate()}</strong><small>${isNaN(dt)?'':dt.toLocaleDateString('en-IN',{month:'short'})}</small></div><div><h3>${esc(e.title)}</h3><p>${icon('location',13)} ${esc(e.location)}</p></div></div><p style="margin-top:16px">${esc(e.description||'More details coming soon.')}</p><div class="info-bottom"><span>${fmtEventDate(e.starts_at)}</span></div></article>`;}).join('')||empty('No events listed yet.','events');
 return `${heading('Campus events','Explore what’s happening around your campus.',isAdmin?actionButton('Create event','event'):badge('EVENT CALENDAR'))}<section class="panel page-panel"><div class="toolbar"><h3>Upcoming & listed events</h3>${badge(state.events.length+' events')}</div><div class="event-grid">${content}</div></section>`;
}
function tasksPage(){
 const content=state.tasks.map(t=>`<div class="list-row"><div class="list-left"><input class="task-check" type="checkbox" data-toggle="task" data-id="${t.id}" ${t.done?'checked':''} aria-label="Complete ${esc(t.title)}"><div><div class="list-title ${t.done?'task-title done':''}">${esc(t.title)}</div><div class="list-sub">${t.due_date?`Due ${fmtDate(t.due_date)}`:'No due date set'}</div></div></div><div class="list-right">${t.done?badge('Done','green'):t.due_date&&t.due_date<today()?badge('Overdue','red'):badge('To do','orange')} ${removeBtn('tasks',t.id)}</div></div>`).join('')||empty('You are all caught up. Add your first reminder.','tasks');
 return `${heading('Tasks & reminders','A simple place for everything you need to remember.',actionButton('New reminder','task'))}<div class="callout green">Reminders appear in your Attendance Manager dashboard. Browser push notifications are not included in this prototype.</div><section class="panel page-panel"><div class="panel-header"><h3 class="panel-title">My personal tasks</h3>${badge(state.tasks.filter(t=>!t.done).length+' open','green')}</div><div class="list-rows">${content}</div></section>`;
}
function subjectsPage(){
 const content=state.subjects.map((s,i)=>`<div class="information-card"><div class="info-top">${mark(s.code,i)}<div class="table-actions">${editBtn('subject',s.id)}${removeBtn('subjects',s.id)}</div></div><h3>${esc(s.name)}</h3><p>Subject code: ${esc(s.code)}</p><p>Faculty: ${esc(s.faculty||'Not assigned')}</p></div>`).join('')||empty('No subjects available.','book');
 return `${heading('Manage subjects','Create subject records used by schedules and attendance.',actionButton('Add subject','subject'))}<div class="callout">Deleting a subject also deletes its associated timetable entries, assignments and attendance records. Use care.</div><section class="panel page-panel"><div class="subject-grid">${content}</div></section>`;
}
function adminRecordsPage(){
 const students=state.students.map(s=>`<option value="${s.id}">${esc(s.name)} · ${esc(s.roll_number||'')}</option>`).join('');
 const subjects=getSubjectChoices().map(([id,label])=>`<option value="${id}">${esc(label)}</option>`).join('');
 const aRows=state.adminRecords.assignments.map(a=>`<tr><td>${esc(a.title)}</td><td>${esc(a.student)} <small>${esc(a.roll_number||'')}</small></td><td>${esc(a.subject)}</td><td>${fmtDate(a.due_date)}</td><td>${a.done?badge('Completed','green'):badge('Pending','orange')}</td></tr>`).join('')||'<tr><td colspan="5">No assignments assigned yet.</td></tr>';
 const attRows=state.adminRecords.attendance.map(a=>`<tr><td>${esc(a.student)}</td><td>${esc(a.roll_number||'')}</td><td>${esc(a.subject)}</td><td>${a.attended} / ${a.total}</td><td>${a.total?percent(a.attended,a.total)+'%':'—'}</td></tr>`).join('')||'<tr><td colspan="5">No attendance records yet.</td></tr>';
 const taskRows=state.adminRecords.tasks.map(t=>`<tr><td>${esc(t.title)}</td><td>${esc(t.student)}</td><td>${fmtDate(t.due_date)}</td><td>${t.done?badge('Done','green'):badge('Open','orange')}</td></tr>`).join('')||'<tr><td colspan="4">No tasks created by admin.</td></tr>';
 const formStyle='class="profile-info admin-form"';
 return `${heading('Academic records','Add and manage academic information for individual students or the whole class.',badge('ADMIN CONTROLS','green'))}
 <div class="callout green">Use this page to assign work, enter attendance, and send academic reminders to students. Changes are saved to the database and appear in student accounts.</div>
 <div class="content-grid"><section class="panel page-panel"><h3 class="panel-title">Assign an assignment</h3><form id="adminAssignmentForm" ${formStyle}><div class="form-field wide"><label>Assignment title</label><input name="title" required maxlength="120" placeholder="e.g. Data Structures lab file"></div><div class="form-field"><label>Subject</label><select name="subject_id" required>${subjects}</select></div><div class="form-field"><label>Assign to</label><select name="student_id"><option value="all">All students</option>${students}</select></div><div class="form-field"><label>Submission deadline</label><input type="date" name="due_date" required></div><div class="form-field wide"><label>Description</label><textarea name="description" rows="2"></textarea></div><div class="wide"><button class="btn primary" type="submit">Assign work</button></div></form></section>
 <section class="panel page-panel"><h3 class="panel-title">Record student attendance</h3><form id="adminAttendanceForm" ${formStyle}><div class="form-field wide"><label>Student</label><select name="student_id" required>${students}</select></div><div class="form-field wide"><label>Subject</label><select name="subject_id" required>${subjects}</select></div><div class="form-field"><label>Classes attended</label><input type="number" name="attended" min="0" max="10000" required value="0"></div><div class="form-field"><label>Total classes</label><input type="number" name="total" min="0" max="10000" required value="0"></div><div class="wide"><button class="btn primary" type="submit">Save attendance</button></div></form></section>
 <section class="panel page-panel"><h3 class="panel-title">Create student reminder</h3><form id="adminTaskForm" ${formStyle}><div class="form-field wide"><label>Student</label><select name="student_id" required>${students}</select></div><div class="form-field wide"><label>Reminder</label><input name="title" required maxlength="140" placeholder="e.g. Submit lab record"></div><div class="form-field wide"><label>Due date (optional)</label><input type="date" name="due_date"></div><div class="wide"><button class="btn primary" type="submit">Create reminder</button></div></form></section></div>
 ${panel('Assignments issued to students',`<div class="table-wrap"><table class="data-table"><thead><tr><th>Assignment</th><th>Student</th><th>Subject</th><th>Due</th><th>Status</th></tr></thead><tbody>${aRows}</tbody></table></div>`,badge(state.adminRecords.assignments.length+' records'))}
 ${panel('Attendance register',`<div class="table-wrap"><table class="data-table"><thead><tr><th>Student</th><th>Roll no.</th><th>Subject</th><th>Attended</th><th>Percentage</th></tr></thead><tbody>${attRows}</tbody></table></div>`,badge(state.adminRecords.attendance.length+' records'))}
 ${panel('Admin-created reminders',`<div class="table-wrap"><table class="data-table"><thead><tr><th>Reminder</th><th>Student</th><th>Due</th><th>Status</th></tr></thead><tbody>${taskRows}</tbody></table></div>`,badge(state.adminRecords.tasks.length+' records'))}`;
}
function studentsPage(){
 const content=state.students.map(s=>`<tr><td><strong>${esc(s.name)}</strong></td><td>${esc(s.roll_number||'—')}</td><td>${esc(s.email)}</td><td>${esc(s.branch)}</td><td>${s.semester}</td><td><div class="table-actions">${removeBtn('admin/students',s.id)}</div></td></tr>`).join('')||`<tr><td colspan="6">${empty('No students registered yet.','users')}</td></tr>`;
 return `${heading('Registered students','Student profiles registered on this local prototype.',actionButton('Add student','student'))}<section class="panel page-panel"><div class="table-wrap"><table class="data-table"><thead><tr><th>Student name</th><th>Roll number</th><th>Email</th><th>Branch</th><th>Semester</th><th></th></tr></thead><tbody>${content}</tbody></table></div></section>`;
}
function profilePage(){const u=state.user;return `${heading('My profile','Your personal and academic information.',badge(u.role.toUpperCase(),'green'))}<div class="profile-grid"><section class="panel profile-identity"><div class="profile-large-avatar">${esc(initials(u.name))}</div><h2>${esc(u.name)}</h2><p>${esc(u.role==='admin'?'Administrator':'Student')}<br>KCC Institute of Technology</p>${badge(u.role==='admin'?'Admin account':'Student account','green')}</section><section class="panel"><div class="panel-header"><h3 class="panel-title">Profile details</h3><span class="muted" style="font-size:10px">Keep your information up to date</span></div><form id="profileForm" class="profile-info"><div class="form-field wide"><label for="profileName">Full name</label><input id="profileName" name="name" maxlength="80" required value="${esc(u.name)}"></div><div class="form-field"><label for="profileEmail">Email</label><input id="profileEmail" disabled value="${esc(u.email)}"></div><div class="form-field"><label for="profileRoll">Roll number</label><input id="profileRoll" disabled value="${esc(u.roll_number||'Administrator')}"></div><div class="form-field"><label for="profileBranch">Branch</label><input id="profileBranch" name="branch" maxlength="80" required value="${esc(u.branch)}"></div><div class="form-field"><label for="profileSemester">Semester</label><select id="profileSemester" name="semester">${Array.from({length:8},(_,i)=>`<option value="${i+1}" ${u.semester===i+1?'selected':''}>Semester ${i+1}</option>`).join('')}</select></div><div class="wide"><button class="btn primary" type="submit">${icon('check',15)} Save profile</button></div></form></section></div>`;}
function render(){
 document.getElementById('userAvatar').textContent=initials(state.user.name);
 document.getElementById('roleLabel').textContent=isAdmin?'Administrator':'Student';
 document.getElementById('roleLabel').classList.toggle('admin',isAdmin);
 const title=navItems.find(n=>n[0]===state.page)?.[1]||'Dashboard';
 document.title=`${title} | Attendance Manager`;
 document.getElementById('pageContent').innerHTML=({
  dashboard:()=>isAdmin?adminHome():studentHome(),timetable:timetablePage,
  assignments:assignmentsPage,attendance:attendancePage,announcements:announcementsPage,
  events:eventsPage,tasks:tasksPage,subjects:subjectsPage,students:studentsPage,records:adminRecordsPage,profile:profilePage
 }[state.page]||(()=>isAdmin?adminHome():studentHome()))();
}
function getSubjectChoices(){return state.subjects.map(s=>[s.id,`${s.code} — ${s.name}`]);}
const modalFields = {
  student:[{name:'name',label:'Full name',required:true},{name:'email',label:'Email address',type:'email',required:true},{name:'roll_number',label:'Roll number',required:true},{name:'branch',label:'Branch',required:true},{name:'semester',label:'Semester',type:'select',required:true,choices:()=>Array.from({length:8},(_,i)=>[i+1,`Semester ${i+1}`])},{name:'password',label:'Temporary password (minimum 8 characters)',type:'password',required:true}],
  task:[{name:'title',label:'Task or reminder',placeholder:'e.g. Revise chapter 3',required:true},{name:'due_date',label:'Due date (optional)',type:'date'}],
  assignment:[{name:'title',label:'Assignment title',placeholder:'e.g. Python lab report',required:true},{name:'subject_id',label:'Subject',type:'select',required:true,choices:()=>getSubjectChoices()},{name:'due_date',label:'Submission deadline',type:'date',required:true},{name:'description',label:'Details (optional)',type:'textarea',wide:true}],
  subject:[{name:'name',label:'Subject name',required:true,placeholder:'e.g. Data Structures'},{name:'code',label:'Short code',required:true,placeholder:'e.g. DSA'},{name:'faculty',label:'Faculty (optional)',wide:true}],
  class:[{name:'subject_id',label:'Subject',type:'select',required:true,choices:()=>getSubjectChoices()},{name:'day',label:'Day of week',type:'select',required:true,choices:()=>['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map(d=>[d,d])},{name:'start_time',label:'Start time',type:'time',required:true},{name:'end_time',label:'End time',type:'time',required:true},{name:'room',label:'Room / location',placeholder:'e.g. Lab 201',wide:true}],
  announcement:[{name:'title',label:'Notice title',required:true,wide:true},{name:'priority',label:'Priority',type:'select',choices:()=>[['normal','General'],['important','Important']],required:true},{name:'body',label:'Announcement text',type:'textarea',required:true,wide:true}],
  event:[{name:'title',label:'Event title',required:true,wide:true},{name:'location',label:'Venue',required:true},{name:'starts_at',label:'Date and time',type:'datetime-local',required:true},{name:'description',label:'Event details',type:'textarea',wide:true}]
};
function fieldMarkup(f,existing={}){const required=f.required?'required':'';let input;const value=String(existing[f.name]??'');
 if(f.type==='textarea')input=`<textarea name="${f.name}" id="field-${f.name}" placeholder="${esc(f.placeholder||'')}" ${required} maxlength="1500">${esc(value)}</textarea>`;
 else if(f.type==='select'){const options=(f.choices?.()||[]).map(([value,label])=>`<option value="${esc(value)}" ${String(value)===String(existing[f.name]??'')?'selected':''}>${esc(label)}</option>`).join('');input=`<select id="field-${f.name}" name="${f.name}" ${required}>${options||'<option value="">No options yet</option>'}</select>`;}
 else input=`<input id="field-${f.name}" name="${f.name}" type="${f.type||'text'}" placeholder="${esc(f.placeholder||'')}" ${required} ${f.type==='date'?'min="2020-01-01"':''} maxlength="${f.name==='body'?1600:200}" value="${esc(value)}">`;
 return `<div class="form-field ${f.wide?'wide':''}"><label for="field-${f.name}">${esc(f.label)}</label>${input}</div>`;
}
function openModal(kind,id=null){
 const config=modalFields[kind];if(!config)return;
 const sources={subject:state.subjects,class:state.timetable,announcement:state.announcements,event:state.events};
 const existing=id!==null?(sources[kind]||[]).find(x=>x.id===Number(id)):null;
 if(id!==null&&!existing){toast('Item not found.',true);return;}
 if(['assignment','class'].includes(kind)&&!state.subjects.length){toast('Add subjects first before using this feature.',true);return;}
 const names={student:'Add student account',assignment:'New assignment',task:'New reminder',subject:'Add a subject',class:'Add a class',announcement:'Publish announcement',event:'Create campus event'};
 const html=`<div class="modal-backdrop" id="modalBackdrop"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="modalTitle"><div class="modal-head"><h2 id="modalTitle">${existing?'Edit '+kind:names[kind]}</h2><button type="button" class="modal-close" data-close-modal aria-label="Close">×</button></div><form id="modalForm" data-kind="${kind}" data-edit-id="${existing?existing.id:''}"><div class="form-grid">${config.map(f=>fieldMarkup(f,existing||{})).join('')}</div><div class="modal-buttons"><button class="btn outline" type="button" data-close-modal>Cancel</button><button class="btn primary" type="submit">Save ${kind==='class'?'class':kind==='announcement'?'announcement':kind}</button></div></form></div></div>`;
 document.getElementById('modalRoot').innerHTML=html;
 document.getElementById('modalBackdrop').addEventListener('click',e=>{if(e.target.id==='modalBackdrop')closeModal();});
 document.getElementById('modalForm').addEventListener('submit',submitModal);
 document.querySelector('#modalForm input, #modalForm select')?.focus();
}
function closeModal(){document.getElementById('modalRoot').innerHTML='';}
async function submitModal(e){
 e.preventDefault();const kind=e.target.dataset.kind;
 const paths={assignment:'assignments',task:'tasks',subject:'subjects',class:'timetable',announcement:'announcements',event:'events',student:'admin/students'};
 const data=Object.fromEntries(new FormData(e.target).entries());
 const editId=e.target.dataset.editId;
 if(data.subject_id)data.subject_id=Number(data.subject_id);
 if(data.semester)data.semester=Number(data.semester);
 if(!data.due_date)delete data.due_date;
 const button=e.target.querySelector('button[type="submit"]');button.disabled=true;
 try{await request('/api/'+paths[kind]+(editId?'/'+editId:''),editId?'PATCH':'POST',data);closeModal();await refresh();toast('Saved successfully.');}
 catch(err){toast(err.message,true);button.disabled=false;}
}
async function refresh(){await loadData();buildNav();render();}
let toastHandle;
function toast(message,error=false){clearTimeout(toastHandle);document.getElementById('toastRoot').innerHTML=`<div class="toast ${error?'error':''}">${esc(message)}</div>`;toastHandle=setTimeout(()=>document.getElementById('toastRoot').innerHTML='',3500);}

document.addEventListener('click',async e=>{
 const nav=e.target.closest('[data-nav]');if(nav){navigate(nav.dataset.nav);return;}
 const action=e.target.closest('[data-action]');if(action){if(action.dataset.action==='records'){navigate('records');return;}openModal(action.dataset.action);return;}
 const edit=e.target.closest('[data-edit]');if(edit){openModal(edit.dataset.edit,edit.dataset.id);return;}
 if(e.target.closest('[data-close-modal]')){closeModal();return;}
 const filter=e.target.closest('[data-filter]');if(filter){state.filter=filter.dataset.filter;render();return;}
 const day=e.target.closest('[data-day]');if(day){state.day=day.dataset.day;render();return;}
 const del=e.target.closest('[data-delete]');if(del){if(!window.confirm('Delete this item? This cannot be undone.'))return;const path=del.dataset.delete;try{await request(`/api/${path}/${del.dataset.id}`,'DELETE');await refresh();toast('Item deleted.');}catch(err){toast(err.message,true);}return;}
 const attend=e.target.closest('[data-save-attendance]');if(attend){const id=attend.dataset.saveAttendance;const attended=Number(document.querySelector(`[data-attended="${id}"]`).value);const total=Number(document.querySelector(`[data-total="${id}"]`).value);try{await request('/api/attendance','PUT',{subject_id:Number(id),attended,total});await refresh();toast('Attendance saved.');}catch(err){toast(err.message,true);}return;}
});
document.addEventListener('change',async e=>{
 const toggle=e.target.closest('[data-toggle]');if(!toggle)return;
 const path=toggle.dataset.toggle==='task'?'tasks':'assignments';
 try{await request(`/api/${path}/${toggle.dataset.id}`,'PATCH',{done:toggle.checked});await refresh();toast(toggle.checked?'Marked complete.':'Marked pending.');}
 catch(err){toast(err.message,true);await refresh();}
});
document.addEventListener('submit',async e=>{
 const adminForms={adminAssignmentForm:'/api/admin/assignments',adminAttendanceForm:'/api/admin/attendance',adminTaskForm:'/api/admin/tasks'};
 if(adminForms[e.target.id]){e.preventDefault();const f=e.target;const d=Object.fromEntries(new FormData(f).entries());for(const k of ['student_id','subject_id','attended','total'])if(d[k]!==undefined && !(k==='student_id' && d[k]==='all'))d[k]=Number(d[k]);if(!d.due_date)delete d.due_date;try{const result=await request(adminForms[f.id],'POST',d);await refresh();toast(f.id==='adminAssignmentForm'&&d.student_id==='all'?`Assignment added for ${result.created} students.`:'Saved successfully.');}catch(err){toast(err.message,true);}return;}
 if(e.target.id!=='profileForm')return;
 e.preventDefault();const f=e.target;
 try{await request('/api/me','PATCH',{name:f.elements.namedItem('name').value,branch:f.elements.namedItem('branch').value,semester:Number(f.elements.namedItem('semester').value)});state.user=await request('/api/me');await refresh();toast('Profile updated.');}catch(err){toast(err.message,true);}
});
document.getElementById('logoutBtn').addEventListener('click',async()=>{
 try{const result=await request('/logout','POST');location.assign(result.redirect);}catch(err){toast(err.message,true);}
});
document.getElementById('menuBtn').addEventListener('click',()=>{document.getElementById('sidebar').classList.add('open');document.getElementById('sidebarOverlay').classList.add('show');});
document.getElementById('sidebarOverlay').addEventListener('click',()=>{document.getElementById('sidebar').classList.remove('open');document.getElementById('sidebarOverlay').classList.remove('show');});
document.getElementById('userAvatar').addEventListener('click',()=>navigate('profile'));
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeModal();});
window.addEventListener('hashchange',()=>{const next=location.hash.slice(1);if(next!==state.page)navigate(next);});
document.getElementById('headerDate').textContent=new Date().toLocaleDateString('en-IN',{weekday:'short',day:'numeric',month:'short',year:'numeric'});
if(!navItems.some(x=>x[0]===state.page))state.page='dashboard';
let latestNoticeId=0;
buildNav();loadData().then(()=>{
 latestNoticeId=Math.max(0,...state.announcements.map(a=>Number(a.id)||0));
 render();
}).catch(err=>{document.getElementById('pageContent').innerHTML=`<div class="panel"><h2>Could not load Attendance Manager</h2><p>${esc(err.message)}</p><button class="btn primary" onclick="location.reload()">Retry</button></div>`;});

// Poll for new notices while the website is open (in-app only; no mobile push).
if(!isAdmin){
 setInterval(async()=>{
  if(document.hidden)return;
  try{
   const notices=await request('/api/announcements');
   const newest=Math.max(0,...notices.map(a=>Number(a.id)||0));
   if(newest>latestNoticeId){
    toast('A new campus announcement has been published.');
    state.announcements=notices;
    if(['dashboard','announcements'].includes(state.page))render();
   }
   latestNoticeId=Math.max(latestNoticeId,newest);
  }catch(e){/* Browser may be offline: keep the current page usable. */}
 },60000);
}
