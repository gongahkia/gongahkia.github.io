// the words on the profile, as they are written there; facts and links come from data.js
const CV = {
  name: "Gabriel Ong", intro: `I’m a full stack engineer in Singapore, studying Computing and Law. I like building useful things for humans and am currently focused on production AI agents.`,
  links: [["Resume", LINKS.resume, "📝"], ["Email", LINKS.email, "✉️"], ["GitHub", LINKS.github, "🐙"], ["LinkedIn", LINKS.linkedin, "💼"]],
  built: S.works.map(w => ({id: w.slug, title: w.title, line: w.summary, date: w.date.slice(-4), href: w.live || w.href, code: w.href, live: w.live, liveLabel: w.liveLabel, prose: w.prose})),
  jobs: S.experience.map(e => ({title: e.title, line: e.details, date: e.date, href: e.href})),
  school: S.education.map(e => ({title: e.details[0], line: [e.title, ...e.details.slice(1)], date: e.date, href: e.href})),
  won: S.awards.map(a => ({title: a.title, line: a.details, date: a.date, href: a.href})),
  off: [["Climbing", LINKS.crux, "🧗"], ["Running", LINKS.strava, "🏃"], ["Reading", LINKS.goodreads, "📚"], ["Films", LINKS.letterboxd, "🎬"]]};
