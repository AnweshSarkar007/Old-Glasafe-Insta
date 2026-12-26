const paths={
tasks:'M9 5H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-3 M9 3h6v4H9z M8.5 14l2.5 2.5 5-5',
send:'M21 3 3 10l7.6 3.4L14 21z M10.6 13.4 21 3',
plus:'M12 5v14M5 12h14', add:'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 12h8m-4-4v8',
people:'M15 20v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M12 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 1 1 7 0 M16 4.3a3.5 3.5 0 0 1 0 6.5M18 14a4.5 4.5 0 0 1 4 4.5V20',
work:'M4 20V10h3v10z M11 20V4h3v16z M18 20V8h3v12z',
approve:'M9 3h6l5 5v12a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M14 3v6h6 M8 14l2.5 2.5L15 12',
panel:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2M9 4v16',
search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M16 16l5 5',
bell:'M18.5 10a6.5 6.5 0 1 0-13 0c0 3-.7 4.5-2 6q-1 1.5 1 1.5h15q2 0 1-1.5c-1.3-1.5-2-3-2-6M10 21q2 1.5 4 0',
down:'M6 9l6 6 6-6',right:'M9 6l6 6-6 6',left:'M15 6l-6 6 6 6', swap:'M8 9l4-4 4 4M8 15l4 4 4-4',
calendar:'M6 5h12q3 0 3 3v10q0 3-3 3H6q-3 0-3-3V8q0-3 3-3M3 10h18M8 3v4m8-4v4M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1',
layers:'M2 8l10-5 10 5-10 5zM2 12l10 5 10-5M2 16l10 5 10-5',
clock:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M12 6.5v6l4 2',
alert:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M12 7v6m0 3v.3',
done:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M8 12l2.5 2.5L16 9',check:'M4 12l5 5L20 6',
list:'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
board:'M3 4h4v15H3zM10 4h4v10h-4zM17 4h4v13h-4z',
sort:'M4 6h16M4 12h11M4 18h6',filter:'M3 8h4m4 0h10M3 16h10m4 0h4M11 8a2 2 0 1 1-4 0 2 2 0 1 1 4 0M17 16a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
bag:'M4 8h16l1 12H3zM8 10V7a4 4 0 0 1 8 0v3',
chart:'M3 4v16h18 M6 15l5-6 4 3 6-7',
social:'M3 10v5h5l12 5V4L8 10H3zM8 10v5M5 15l2 6h4l-2-5',
box:'M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5',
code:'M7 7l-5 5 5 5m10-10 5 5-5 5M14 4l-4 16',
link:'M10 13a4.5 4.5 0 0 0 6.5 0l4-4A4.5 4.5 0 0 0 14 3l-2 2M14 11a4.5 4.5 0 0 0-6.5 0l-4 4A4.5 4.5 0 0 0 10 21l2-2',
close:'M6 6l12 12M18 6 6 18',dots:'M5 12h.1m6.9 0h.1m6.9 0h.1',
lock:'M5 10h14v11H5zM8 10V7a4 4 0 0 1 8 0v3M12 15v2',
logout:'M10 4H4v16h6M9 12h12m-4-4 4 4-4 4',play:'M6 4v16l13-8z',pause:'M8 5v14M16 5v14',reset:'M4 10a8 8 0 1 1 1 7M4 4v6h6',info:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0M12 11v5m0-9v.3',grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
edit:'M4 16 17 3l4 4-13 13-5 1zM14 6l4 4',user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2'
}
const icon=(name,s=18)=>`<svg aria-hidden="true" width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${name==='dots'?3.5:1.8}" stroke-linejoin="round" stroke-linecap="round"><path d="${paths[name]}"/></svg>`
const logo=`<svg aria-hidden="true" width="36" height="36" viewBox="0 0 36 36" fill="none"><path d="M3 16 14 27 32 7" stroke="#10a791" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 5 14 15 22 6" stroke="#6d94ec" stroke-width="5.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`
const art=`<svg class="wave" viewBox="0 0 250 180" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="a" x2="0.9" y2="1"><stop stop-color="#45cfba"/><stop offset="1" stop-color="#8caaf9"/></linearGradient></defs>${Array.from({length:36},(_,i)=>`<path d="M-20 ${22+i*4} C72 ${-12+i*6},117 ${202-i*3},280 ${26+i*4}" stroke="url(#a)" fill="none" stroke-width=".85" opacity=".43"/>`).join('')}${Array.from({length:27},(_,i)=>`<path d="M-20 ${122+i*2.8} C100 ${190+i*1.5},130 ${-32+i*6},280 ${14+i*6}" fill="none" stroke="#45c7bf" opacity=".34" stroke-width=".8"/>`).join('')}</svg>`
