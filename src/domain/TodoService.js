import { DestinationRules } from './DestinationRules.js';
import { GeographyData } from './GeographyData.js';

const generateId = () => globalThis.crypto.randomUUID();

export const VALID_TODO_STATUSES = ['À faire', 'En cours', 'Fait'];
export const VALID_TODO_CATEGORIES = ['Formalités', 'Santé', 'Bagages', 'Finances', 'Autre'];
export const VALID_PRIORITIES = ['Haute', 'Moyenne', 'Basse'];

export class TodoService {
  /**
   * Tâches proposées à la création d'un voyage, selon la destination (REQ-4.1, REQ-4.3).
   * `key` identifie les tâches dont dépend une alerte.
   */
  static createDefaultTodos(country, { days = 0, passports = [] } = {}) {
    const rules = DestinationRules.getRules(country, { days, passports });
    const isCameroon = GeographyData.findCountry(country)?.code === 'CM';
    const todos = [];
    const add = (category, priority, title, notes = '', key) => {
      todos.push({ id: generateId(), title, category, priority, status: 'À faire', notes, ...(key ? { key } : {}) });
    };

    if (rules.zone !== 'autre') {
      if (rules.zone !== 'france') {
        add('Formalités', 'Haute', 'Pièce d’identité en cours de validité', 'Carte d’identité ou passeport, avec le titre de séjour si besoin');
      }
      add('Formalités', 'Haute', 'Billets de transport');
      add('Formalités', 'Moyenne', 'Logement réservé');
      if (rules.zone === 'schengen') {
        add('Santé', 'Moyenne', 'Carte européenne d’assurance maladie', 'Gratuite, à demander sur ameli.fr');
      }
      add('Bagages', 'Moyenne', 'Chargeur et batterie externe');
      return todos;
    }

    // --- Hors libre circulation ---
    add('Formalités', 'Haute',
      isCameroon ? 'Vérifier la validité du passeport (> 6 mois après retour)' : 'Vérifier la validité du passeport',
      rules.passport ? `Passeport ${rules.passport}` : '');

    const { entry } = rules;
    if (entry.kind === 'visa') {
      add('Formalités', 'Haute', 'Demande et obtention du Visa',
        entry.note || 'Selon le passeport. L’indiquer dans le Profil permet de préciser la règle.', 'entree');
    } else if (entry.kind === 'autorisation') {
      add('Formalités', 'Haute', `Demander l’autorisation de voyage ${entry.name}`, entry.note, 'entree');
    } else if (entry.kind === 'verifier') {
      add('Formalités', 'Haute', 'Vérifier les conditions d’entrée (passeport, visa, vaccins)', 'diplomatie.gouv.fr, Conseils aux voyageurs', 'entree');
    }

    add('Formalités', 'Haute', 'Billets d’avion aller-retour', 'Garder le PDF sur le téléphone');
    if (!isCameroon) add('Formalités', 'Moyenne', 'Logement réservé');
    add('Formalités', 'Moyenne', 'Assurance voyage & assistance rapatriement');

    if (rules.yellowFever === 'exigee') {
      add('Santé', 'Haute', 'Vaccin Fièvre Jaune (carnet jaune obligatoire)', 'Exigé à l’arrivée. À faire au moins 10 jours avant, dans un centre agréé.', 'fievre-jaune');
    } else if (rules.yellowFever === 'conseillee') {
      add('Santé', 'Moyenne', 'Vaccin fièvre jaune (conseillé)', 'À voir avec un médecin', 'fievre-jaune');
    }
    if (rules.malaria) {
      add('Santé', 'Haute', isCameroon ? 'Traitement préventif Paludisme (Malarone/Doxycycline)' : 'Prévention du paludisme', 'Consulter un médecin pour l’ordonnance');
      add('Santé', 'Haute', isCameroon ? 'Répulsif moustiques zone tropicale 50% DEET' : 'Répulsif moustiques', 'Pour la peau et les vêtements');
    }

    if (isCameroon) add('Bagages', 'Moyenne', 'Vêtements légers en coton / lin & tenue de pluie', 'Climat chaud et humide');
    add('Bagages', 'Moyenne', isCameroon ? 'Adaptateur prises universel & batterie externe (Powerbank)' : 'Adaptateur de prise et batterie externe');
    if (isCameroon) add('Bagages', 'Moyenne', 'Cadeaux pour la famille et les amis sur place', 'Chocolats, parfums ou spécialités');

    if (rules.cfa) add('Finances', 'Haute', 'Prévoir espèces de réserve (Euros à changer en FCFA)', 'Billets d’euros propres sans déchirure');
    add('Finances', 'Moyenne', isCameroon ? 'Informer sa banque du voyage au Cameroun' : 'Informer sa banque du voyage', 'Éviter le blocage de la carte bancaire');
    if (isCameroon) add('Finances', 'Haute', 'Acheter carte SIM locale à l’arrivée (Orange ou MTN)', 'Aéroport ou agence officielle avec pièce d’identité');
    return todos;
  }

  /**
   * Ajoute une nouvelle tâche personnalisée
   */
  static addTodo(todos, { title, category = 'Autre', priority = 'Moyenne', dueDate = null, notes = '' }) {
    if (!title || !title.trim()) {
      throw new Error('Le titre de la tâche est obligatoire');
    }

    const newTodo = {
      id: generateId(),
      title: title.trim(),
      category: VALID_TODO_CATEGORIES.includes(category) ? category : 'Autre',
      priority: VALID_PRIORITIES.includes(priority) ? priority : 'Moyenne',
      status: 'À faire',
      dueDate: dueDate || null,
      notes: notes ? notes.trim() : ''
    };

    todos.push(newTodo);
    return newTodo;
  }

  /**
   * Met à jour le statut d'une tâche
   */
  static updateTodoStatus(todos, id, newStatus) {
    if (!VALID_TODO_STATUSES.includes(newStatus)) {
      throw new Error(`Statut invalide : ${newStatus}. Statuts valides : ${VALID_TODO_STATUSES.join(', ')}`);
    }

    const todo = todos.find(t => t.id === id);
    if (!todo) {
      throw new Error(`Tâche introuvable avec l'id : ${id}`);
    }

    todo.status = newStatus;
    return todo;
  }

  /**
   * Bascule rapide d'un tap (REQ-2.5) : Fait -> À faire ; À faire / En cours -> Fait.
   */
  static toggleDone(todos, id) {
    const todo = todos.find(t => t.id === id);
    if (!todo) {
      throw new Error(`Tâche introuvable avec l'id : ${id}`);
    }
    todo.status = todo.status === 'Fait' ? 'À faire' : 'Fait';
    return todo;
  }

  /**
   * Modifie l'ensemble des champs d'une tâche
   */
  static updateTodo(todos, id, updates = {}) {
    const todo = todos.find(t => t.id === id);
    if (!todo) {
      throw new Error(`Tâche introuvable avec l'id : ${id}`);
    }

    if (updates.title !== undefined) {
      if (!updates.title || !updates.title.trim()) {
        throw new Error('Le titre de la tâche ne peut pas être vide');
      }
      todo.title = updates.title.trim();
    }

    if (updates.category !== undefined) {
      todo.category = VALID_TODO_CATEGORIES.includes(updates.category) ? updates.category : 'Autre';
    }

    if (updates.priority !== undefined) {
      todo.priority = VALID_PRIORITIES.includes(updates.priority) ? updates.priority : 'Moyenne';
    }

    if (updates.status !== undefined) {
      if (!VALID_TODO_STATUSES.includes(updates.status)) {
        throw new Error(`Statut invalide : ${updates.status}. Statuts valides : ${VALID_TODO_STATUSES.join(', ')}`);
      }
      todo.status = updates.status;
    }

    if (updates.dueDate !== undefined) {
      todo.dueDate = updates.dueDate || null;
    }

    if (updates.notes !== undefined) {
      todo.notes = updates.notes ? updates.notes.trim() : '';
    }

    return todo;
  }

  /**
   * Supprime une tâche
   */
  static deleteTodo(todos, id) {
    const index = todos.findIndex(t => t.id === id);
    if (index === -1) {
      throw new Error(`Tâche introuvable avec l'id : ${id}`);
    }
    const [deleted] = todos.splice(index, 1);
    return deleted;
  }

  /**
   * Calcule le taux d'avancement
   */
  static calculateProgress(todos) {
    if (!todos || todos.length === 0) {
      return { total: 0, completed: 0, inProgress: 0, todo: 0, percentage: 0 };
    }

    const total = todos.length;
    const completed = todos.filter(t => t.status === 'Fait').length;
    const inProgress = todos.filter(t => t.status === 'En cours').length;
    const todo = todos.filter(t => t.status === 'À faire').length;
    const percentage = Math.round((completed / total) * 100);

    return { total, completed, inProgress, todo, percentage };
  }

  /**
   * Filtre les tâches par catégorie
   */
  static filterByCategory(todos, category) {
    if (!category || category === 'Tous') return [...todos];
    return todos.filter(t => t.category.toLowerCase() === category.toLowerCase());
  }
}
