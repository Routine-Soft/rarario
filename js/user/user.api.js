// Rotas de /users e /churchs do rara-backend (espelha lib/api/user_api.dart).
import { httpClient } from '../shared/httpClient.js'

// email salvo sem espaços e minúsculo
export const normalizeEmail = (email) => String(email ?? '').replace(/\s/g, '').toLowerCase()

// O site é só da Comunhão RARA Rio (id da igreja no rara-backend)
export const CHURCH = { id: '6a849caa758b9ced04dcc4a3', name: 'Comunhão Rara Rio' }

export const userApi = {
    login: (email, password) => httpClient.post('/users/login', { email: normalizeEmail(email), password }),
    // Troca o idToken do Google pela sessão (cria a conta se for nova)
    loginWithGoogle: (idToken) => httpClient.post('/users/google', { idToken }),
    // Cadastro público (a própria pessoa)
    register: (fields) => httpClient.post('/users', { ...fields, email: normalizeEmail(fields.email) }),
    logout: () => httpClient.post('/users/logout'),
    getById: (id) => httpClient.get(`/users/${id}`),
    getAll: (churchId) => httpClient.get(churchId ? `/users?churchId=${encodeURIComponent(churchId)}` : '/users'),
    patch: (id, fields) => httpClient.patch(`/users/${id}`, fields),
    // Status, facilitador, convite da graça e batizado
    patchIntegration: (id, fields) => httpClient.patch(`/users/facilitator/${id}`, fields),
    delete: (id) => httpClient.delete(`/users/${id}`),
    updatePassword: (id, newPassword, currentPassword) =>
        httpClient.post(`/users/${id}/password`, { newPassword, currentPassword }),
    // Entra ou sai da equipe de um departamento (ex.: 'avancai')
    setTeam: (id, team, add) => (add
        ? httpClient.put(`/users/${id}/team/${team}`)
        : httpClient.delete(`/users/${id}/team/${team}`)),
}

export const GENDERS = ['Masculino', 'Feminino']

// Enums `status` e `invitationofgrace` do backend
export const STATUSES = ['Presente', 'Ausente', 'Se desligou do ministério']
export const INVITATIONS = ['Aceitou Jesus', 'Reconciliou', 'Troca de Igreja', 'Recebeu Oração', 'Não preencheu']
// O que o backend grava quando ninguém acompanha a pessoa
export const NO_FACILITATOR = 'Não possui'

// Cargos eclesiásticos — enum ECCLESIASTICAL_ROLES do backend ('nenhum' não se mistura com os outros)
export const ECCLESIASTICAL_ROLES = [
    ['nenhum', 'Nenhum'],
    ['pastor', 'Pastor(a)'],
    ['presbitero', 'Presbítero(a)'],
    ['apostolo', 'Apóstolo(a)'],
    ['diacono', 'Diácono(a)'],
    ['obreiro', 'Obreiro(a)'],
    ['evangelista', 'Evangelista'],
]

// Países com DDI, usados no telefone (lib/constants/register_constants.dart)
export const COUNTRIES = [
    ['Brasil (+55)', '+55'],
    ['Estados Unidos (+1)', '+1'],
    ['Canadá (+1)', '+1'],
    ['México (+52)', '+52'],
    ['Argentina (+54)', '+54'],
    ['Chile (+56)', '+56'],
    ['Colombia (+57)', '+57'],
    ['Peru (+51)', '+51'],
    ['Venezuela (+58)', '+58'],
    ['Portugal (+351)', '+351'],
    ['Espanha (+34)', '+34'],
    ['França (+33)', '+33'],
    ['Alemanha (+49)', '+49'],
    ['Itália (+39)', '+39'],
    ['Reino Unido (+44)', '+44'],
    ['Austrália (+61)', '+61'],
    ['Nova Zelândia (+64)', '+64'],
    ['Japão (+81)', '+81'],
    ['China (+86)', '+86'],
    ['Índia (+91)', '+91'],
    ['Moçambique (+258)', '+258'],
    ['Angola (+244)', '+244'],
]

// Cargos que abrem o Painel do Professor (mesmos do "Avançai Liderança" no app;
// a equipe do Avançai vale como o líder)
export const TEACHER_ROLES = ['super_admin', 'pastor_local', 'secretaria_igreja', 'avancai_lider', 'avancai_equipe']

export const isTeacher = (user) => (user?.roles ?? []).some((role) => TEACHER_ROLES.includes(role))
export const isSuperAdmin = (user) => (user?.roles ?? []).includes('super_admin')

// Quem monta a equipe do Avançai (cargos reais: a equipe não monta a própria
// equipe; espelha canManageTeam do backend)
export const canManageAvancaiTeam = (user) =>
    (user?.roles ?? []).some((role) => ['super_admin', 'pastor_local', 'secretaria_igreja', 'avancai_lider'].includes(role))
export const isAvancaiTeam = (user) => (user?.roles ?? []).includes('avancai_equipe')

const hasRole = (user, allowed) => (user?.roles ?? []).some((role) => allowed.includes(role))

// Criar, editar e apagar aulas (LESSON_EDITORS do backend, com a equipe)
export const canEditLessons = (user) => hasRole(user, ['super_admin', 'avancai_lider', 'avancai_equipe'])
// Excluir pessoas (DELETE /users/:id)
export const canDeleteUsers = (user) => hasRole(user, ['super_admin', 'pastor_local', 'avancai_lider', 'avancai_equipe'])

// Link do WhatsApp para o telefone salvo (DDI + DDD + número)
export const whatsAppUrl = (phone) => `https://wa.me/${String(phone ?? '').replace(/\D/g, '')}`
