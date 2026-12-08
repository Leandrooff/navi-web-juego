import React, { useEffect, useState } from 'react';
import { request } from '../services/api.js';
import Button from '../components/Button.jsx';
import { Avatar, ErrorNotice, Icon, Loading, Logo, Modal } from '../components/GameUI.jsx';
import Report, { downloadCsv } from './Report.jsx';
import './classroom.css';

export default function Classroom({ stories, user, onHome, onAccount, onLogout }) {
  const [groups, setGroups] = useState(null);
  const [groupId, setGroupId] = useState(null);
  const [detail, setDetail] = useState(null);
  const [studentId, setStudentId] = useState(null);
  const [storyId, setStoryId] = useState('');
  const [search, setSearch] = useState('');
  const [participation, setParticipation] = useState('all');
  const [groupError, setGroupError] = useState('');
  const [actionError, setActionError] = useState('');
  const [notice, setNotice] = useState('');
  const [loading, setLoading] = useState(false);
  const [working, setWorking] = useState(false);
  const [newGroup, setNewGroup] = useState(false);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    request('/classrooms', { signal: controller.signal })
      .then(items => {
        if (controller.signal.aborted) return;
        setGroups(items);
        setGroupId(current => current ?? items[0]?.id ?? null);
      })
      .catch(failure => {
        if (controller.signal.aborted) return;
        setGroups([]);
        setGroupError(failure.message);
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!groupId) return;
    const controller = new AbortController();
    setLoading(true);
    setGroupError('');
    request('/classrooms/' + groupId, { signal: controller.signal })
      .then(group => {
        if (!controller.signal.aborted) setDetail(group);
      })
      .catch(failure => {
        if (controller.signal.aborted) return;
        setDetail(null);
        setGroupError(failure.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [groupId, reload]);

  useEffect(() => {
    const refresh = () => setReload(value => value + 1);
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  function selectGroup(id) {
    setGroupId(id);
    setDetail(null);
    setStudentId(null);
    setStoryId('');
    setSearch('');
    setParticipation('all');
    setGroupError('');
    setActionError('');
    setNotice('');
  }

  async function createGroup(event) {
    event.preventDefault();
    if (working) return;
    const body = Object.fromEntries(new FormData(event.currentTarget));
    setWorking(true);
    setActionError('');
    try {
      const group = await request('/classrooms', { method: 'POST', body });
      setGroups(current => [...(current ?? []), group]);
      selectGroup(group.id);
      setNewGroup(false);
      setNotice('Grupo creado.');
    } catch (failure) {
      setActionError(failure.message);
    } finally {
      setWorking(false);
    }
  }

  async function updateGroup(path, options, message) {
    if (!groupId || working || loading) return;
    setWorking(true);
    setActionError('');
    setNotice('');
    try {
      await request('/classrooms/' + groupId + path, options);
      setReload(value => value + 1);
      setNotice(message);
    } catch (failure) {
      setActionError(failure.message);
    } finally {
      setWorking(false);
    }
  }

  function assignAdventure(event) {
    event.preventDefault();
    const body = Object.fromEntries(new FormData(event.currentTarget));
    return updateGroup('/assignments', { method: 'POST', body }, 'Aventura asignada al grupo.');
  }

  const students = detail?.students ?? [];
  const query = search.trim().toLocaleLowerCase('es');
  const matchesStudent = student => {
    const matchesSearch = student.nickname.toLocaleLowerCase('es').includes(query);
    const active = Number(student.attempts) > 0;
    return matchesSearch && (participation === 'all' || active === (participation === 'active'));
  };
  const visible = students.filter(matchesStudent);
  const student = visible.find(item => item.id === studentId) ?? visible[0];
  const story = stories.find(item => String(item.id) === storyId) ?? null;
  const disabled = working || loading;
  const metrics = [
    ['people', students.length, 'Estudiantes vinculados'],
    ['leaf', students.filter(item => Number(item.attempts) > 0).length, 'Con actividad'],
    ['star', students.reduce((total, item) => total + Number(item.completed), 0), 'Aventuras completadas'],
  ];

  async function exportGroup() {
    if (disabled) return;
    setWorking(true);
    setActionError('');
    try {
      const fresh = await request('/classrooms/' + groupId);
      setDetail(fresh);
      const rows = fresh.students.filter(matchesStudent);
      if (!rows.length) {
        setNotice('No hay estudiantes para exportar con los filtros actuales.');
        return;
      }
      downloadCsv('NAVI-grupo.csv', ['Alias', 'Edad', 'Intentos', 'Completadas', 'Última actividad'],
        rows.map(item => [item.nickname, item.age, item.attempts, item.completed, item.last_activity]));
    } catch (failure) {
      setDetail(null);
      setActionError(failure.message);
    } finally {
      setWorking(false);
    }
  }

  return (
    <div className="academy-layout">
      <aside className="academy-sidebar">
        <button type="button" className="academy-brand" onClick={onHome} aria-label="NAVI, ir al inicio">
          <Logo small /><span>AULA</span>
        </button>
        <nav aria-label="Navegación del aula">
          <button type="button" onClick={onHome}><Icon name="home" />Inicio</button>
          <a href="#academy-group"><Icon name="people" />Aula</a>
          <a href="#academy-reports" aria-current="page"><Icon name="book" />Reportes</a>
          <a href="#academy-assignments"><Icon name="leaf" />Aventuras</a>
          <button type="button" onClick={onAccount}><Icon name="settings" />Configuración</button>
        </nav>
      </aside>

      <div className="academy-main">
        <div className="academy-account">
          <span>{user?.name}</span>
          <button type="button" onClick={onAccount}>Mi cuenta</button>
          <button type="button" onClick={onLogout}>Cerrar sesión</button>
        </div>
        <header id="academy-group" className="academy-heading" tabIndex={-1}>
          <h1>Reportes de progreso</h1>
          <div className="academy-group-controls">
            <label>
              Mi grupo
              <select value={groupId ?? ''} disabled={working || !groups?.length}
                onChange={event => selectGroup(Number(event.target.value))}>
                {!groups?.length && <option value="">Sin grupos todavía</option>}
                {groups?.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
              </select>
            </label>
            <button type="button" className="academy-outline" disabled={working || !groups}
              onClick={() => { setActionError(''); setNewGroup(true); }}>+ Crear grupo</button>
          </div>
        </header>

        <ErrorNotice error={groupError} />
        {!newGroup && <ErrorNotice error={actionError} />}
        {notice && <p className="academy-notice" role="status">{notice}</p>}
        {(!groups || (groupId && !detail && !groupError)) && <Loading text="Cargando el aula…" />}
        {groups && !groupId && !groupError && (
          <section className="academy-panel academy-empty">
            <Icon name="people" size={40} />
            <h2>Crea tu primer grupo</h2>
            <p>Comparte su código con las familias para consultar los reportes de sus estudiantes.</p>
          </section>
        )}

        {detail && (
          <>
            <section className="academy-metrics" aria-label="Totales del grupo">
              {metrics.map(([icon, amount, label]) => (
                <div className="academy-panel academy-metric" key={icon}>
                  <Icon name={icon} size={36} />
                  <div><strong>{amount}</strong><span>{label}</span></div>
                </div>
              ))}
            </section>

            <details className="academy-link-code">
              <summary>Código para familias <strong>{detail.group.join_code}</strong></summary>
              <div>
                <p>Cada tutor revisa el grupo {detail.group.name} y autoriza la vinculación desde su cuenta.</p>
                <button type="button" className="academy-outline" disabled={disabled}
                  onClick={() => updateGroup('/rotate-code', { method: 'POST' }, 'Código renovado.')}>Renovar código</button>
              </div>
            </details>

            <div id="academy-reports" className="academy-report-layout" tabIndex={-1}>
              <section className="academy-panel academy-roster" aria-labelledby="academy-students">
                <div className="academy-roster-heading">
                  <h2 id="academy-students">Estudiantes</h2>
                  <button type="button" className="academy-outline" disabled={disabled || !visible.length}
                    onClick={exportGroup}>Exportar grupo CSV</button>
                </div>
                <div className="academy-story-filter">
                  <label>
                    Aventura del reporte
                    <select value={storyId} onChange={event => setStoryId(event.target.value)}>
                      <option value="">Todas las aventuras</option>
                      {stories.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                    </select>
                  </label>
                </div>
                <div className="academy-roster-filters">
                  <label>
                    Buscar estudiante
                    <input type="search" value={search} placeholder="Buscar por alias" disabled={working}
                      onChange={event => setSearch(event.target.value)} />
                  </label>
                  <label>
                    Participación
                    <select value={participation} disabled={working} onChange={event => setParticipation(event.target.value)}>
                      <option value="all">Todos</option>
                      <option value="active">Con actividad</option>
                      <option value="new">Sin actividad</option>
                    </select>
                  </label>
                </div>
                <ul className="academy-student-list">
                  {visible.map(item => {
                    const completed = Number(item.completed);
                    const active = Number(item.attempts) > 0;
                    const tone = completed ? 'complete' : active ? 'active' : 'empty';
                    const status = completed
                      ? completed + (completed === 1 ? ' completada' : ' completadas')
                      : active ? 'Con actividad' : 'Sin actividad';
                    return (
                      <li key={item.id}>
                        <button type="button" className="academy-student" onClick={() => setStudentId(item.id)}
                          aria-pressed={student?.id === item.id} aria-controls="academy-student-report">
                          <Avatar name={item.avatar} color={item.navi_color} />
                          <span className="academy-student-name"><strong>{item.nickname}</strong>
                            <small>{item.age} años · {item.attempts} recorridos</small></span>
                          <span className={'academy-status ' + tone}>{status}</span>
                          <Icon name="arrow" size={17} />
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {!visible.length && (
                  <div className="academy-empty">
                    <Icon name="people" size={34} />
                    <p>{students.length ? 'No hay estudiantes que coincidan con los filtros.'
                      : 'Los perfiles aparecerán cuando sus tutores autoricen la vinculación.'}</p>
                  </div>
                )}
              </section>

              <section id="academy-student-report" className="academy-paper academy-report-panel" aria-label="Reporte individual">
                {student ? (
                  <Report key={groupId + ':' + student.id} child={student} story={story} variant="modern" />
                ) : (
                  <div className="academy-empty">
                    <Icon name="book" size={42} /><h2>Reporte individual</h2>
                    <p>Selecciona un estudiante de la lista para consultar sus decisiones y recuerdos.</p>
                  </div>
                )}
              </section>
            </div>

            <section id="academy-assignments" className="academy-paper academy-assignments" tabIndex={-1}>
              <h2>La próxima aventura del grupo</h2>
              <form className="academy-assignment-form" onSubmit={assignAdventure}>
                <label>
                  Aventura
                  <select name="story_id" required>
                    {!stories.length && <option value="">Sin aventuras publicadas</option>}
                    {stories.map(item => <option key={item.id} value={item.id}>{item.title}</option>)}
                  </select>
                </label>
                <label>Fecha orientativa<input type="date" name="due_date" /></label>
                <Button disabled={disabled || !stories.length}>Asignar aventura</Button>
              </form>
              {detail.assignments.map(assignment => (
                <div className="linked-class" key={assignment.id}>
                  <span><strong>{assignment.title}</strong>
                    <small>{assignment.due_date ? 'Para el ' + assignment.due_date : 'Sin fecha límite'}</small></span>
                  <button type="button" disabled={disabled}
                    onClick={() => updateGroup('/assignments/' + assignment.id, { method: 'DELETE' }, 'Asignación retirada.')}>
                    Retirar asignación
                  </button>
                </div>
              ))}
            </section>
          </>
        )}
      </div>

      {newGroup && (
        <Modal title="Crear grupo" onClose={() => setNewGroup(false)}>
          <form onSubmit={createGroup}>
            <label>Nombre del grupo<input name="name" required maxLength={100} placeholder="Por ejemplo: 4to B" /></label>
            <ErrorNotice error={actionError} />
            <Button disabled={working}>Crear grupo</Button>
          </form>
        </Modal>
      )}
    </div>
  );
}
