// helpers every draft uses; content comes from data.js
const S = window.SITE, $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const esc = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"})[c]);
const LINKS = {resume: "https://gabrielongzm.com/resume/main.pdf", email: "mailto:gabrielzmong@gmail.com", github: "https://github.com/gongahkia", linkedin: "https://www.linkedin.com/in/gabriel-zmong/", x: "https://x.com/gongahkia", letterboxd: "https://letterboxd.com/gongahkia/", goodreads: "https://www.goodreads.com/user/show/198498126-gongahkia", crux: "https://www.cruxapp.ca/app/users/119044", strava: "https://www.strava.com/athletes/55721380", blog: "https://gabrielongzm.com/blog/", wiki: "https://gabrielongzm.com/personal-wiki/", work: "https://gabrielongzm.com/work/"};
const monthOf = s => { const m = String(s).match(/([A-Z][a-z]{2}) (\d{4})/); return m ? new Date(`1 ${m[1]} ${m[2]}`) : new Date(`1 Jan ${String(s).match(/\d{4}/)}`); }; // first month named in a date range
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
