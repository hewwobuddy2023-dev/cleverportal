import {mountMix} from './mix-tool.mjs';
import {mountArrangement} from './arrangement-tool.mjs';
import {mountEnvelope} from './envelope.mjs';
const files = new Map([
  ['06', 'workflow'], ['08', 'workflow'], ['19', 'workflow'], ['40', 'workflow'],
  ['24', 'bass'], ['31', 'bass'], ['36', 'arrangement'], ['38', 'arrangement']
]);
const pending = new Map();
function load(name) {
  if (!pending.has(name)) {
    const request = fetch(new URL(name + '.json', import.meta.url)).then(response => {
      if (!response.ok) throw new Error('Study data unavailable');
      return response.json();
    }).catch(error => {
      pending.delete(name);
      throw error;
    });
    pending.set(name, request);
  }
  return pending.get(name);
}
function add(parent, tag, text) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  parent.append(node);
  return node;
}
function link(parent, url, label) {
  const address = new URL(url, location.href);
  if (address.protocol !== 'https:' && address.origin !== location.origin) return;
  const a = add(parent, 'a', label);
  a.href = address.href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
}
function list(parent, values, tag = 'ul') {
  if (!values?.length) return;
  const group = add(parent, tag);
  for (const value of values) add(group, 'li', typeof value === 'string' ? value : value.text);
}
function renderQuestions(parent, questions = []) {
  if (!questions.length) return;
  add(parent, 'h3', 'Transfer practice');
  add(parent, 'p', 'Try each case before looking at the explanation. These practice results do not affect the lesson gate.');
  for (const item of questions) {
    const group = add(parent, 'fieldset');
    add(group, 'legend', item.stem);
    const live = add(group, 'p');
    live.setAttribute('role', 'status');
    for (const option of item.options) {
      const button = add(group, 'button', option.text);
      button.type = 'button';
      button.style.display = 'block';
      button.style.marginBlock = '.45rem';
      button.style.minHeight = '44px';
      button.onclick = () => {
        live.textContent = (item.answer.includes(option.id) ? 'Correct. ' : 'Try again. ') + option.rationale;
      };
    }
  }
}
export async function mountStudy(lecture, id) {
  const data = await load(files.get(id));
  if (!lecture.isConnected || lecture.querySelector('.applied-study')) return;
  const study = data.find(entry => entry.id === id);
  if (!study) return;
  const panel = add(lecture, 'details');
  panel.className = 'applied-study deep-reading';
  add(panel, 'summary', 'Studio study: ' + study.title);
  const body = add(panel, 'div');
  body.className = 'deep-content';
  list(body, study.objectives);
  for (const section of study.sections) {
    add(body, 'h3', section.title);
    for (const text of section.paragraphs) add(body, 'p', text);
  }
  for (const source of study.sourceLinks || []) {
    const p = add(body, 'p');
    link(p, source.url, source.title || source.label || 'Primary source');
    if (source.prompt) p.append(document.createTextNode(' · ' + source.prompt));
  }
  const exercise = study.exercise;
  if (exercise) {
    add(body, 'h3', exercise.title || 'Studio assignment');
    add(body, 'p', typeof exercise === 'string' ? exercise : exercise.scenario || exercise.goal || exercise.task);
    list(body, exercise.steps || exercise.deliverables, 'ol');
    if (exercise.notes?.length) {
      add(body, 'p', `At ${exercise.bpm} BPM. Onsets are measured in beats from the start.`);
      list(body, exercise.notes.map(note =>
        `MIDI ${note.midi}, onset ${note.onset}, duration ${note.length} beats, velocity ${note.velocity}`));
    }
    const rubric = exercise.rubric?.map(row => typeof row === 'string' ? row : row.criterion + (row.points ? ' · ' + row.points + ' points' : ''));
    list(body, rubric);
  }
  if (id === '24' || id === '31') mountEnvelope(body);
  if (id === '36' || id === '38') mountArrangement(body);
  if (id === '40') mountMix(body);
  renderQuestions(body, study.questions);
}
