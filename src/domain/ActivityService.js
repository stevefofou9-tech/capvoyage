const generateId = () => globalThis.crypto.randomUUID();

export const VALID_ACTIVITY_STATUSES = ['À planifier', 'Confirmé', 'Effectué', 'Annulé'];
export const VALID_ACTIVITY_CATEGORIES = [
  'Famille',
  'Amis',
  'Loisir',
  'Sorties',
  'Travail',
  'Logistique',
  'Découverte',
  'Santé',
  'Autre'
];

export class ActivityService {
  /**
   * Création rapide en 2 secondes (titre seul obligatoire)
   */
  static addActivity(trip, { dayId, title, category = 'Autre', time = '', location = '', contactIds = [], notes = '' }) {
    if (!title || !title.trim()) {
      throw new Error("Le titre de l'activité est obligatoire");
    }

    const hasDay = dayId !== undefined && dayId !== null && dayId !== '';
    const day = hasDay ? trip.days.find(d => d.id === dayId || d.dayNumber === Number(dayId)) : null;
    if (hasDay && !day) {
      throw new Error(`Journée introuvable pour l'identifiant : ${dayId}`);
    }

    if (day && !day.activities) {
      day.activities = [];
    }

    const newActivity = {
      id: generateId(),
      title: title.trim(),
      category: VALID_ACTIVITY_CATEGORIES.includes(category) ? category : 'Autre',
      time: time ? time.trim() : '',
      location: location ? location.trim() : '',
      contactIds: Array.isArray(contactIds) ? [...contactIds] : [],
      status: 'À planifier',
      notes: notes ? notes.trim() : '',
      createdAt: new Date().toISOString()
    };

    if (day) {
      newActivity.dayId = day.id;
      day.activities.push(newActivity);
    } else {
      // Idée : activité sans jour (ADR-007)
      if (!Array.isArray(trip.ideas)) trip.ideas = [];
      trip.ideas.push(newActivity);
    }
    trip.updatedAt = new Date().toISOString();
    return newActivity;
  }

  /**
   * Recherche d'une activité par son ID
   */
  static findActivity(trip, activityId) {
    const idea = (trip.ideas || []).find(a => a.id === activityId);
    if (idea) return { activity: idea, day: null };
    for (const day of trip.days) {
      if (day.activities) {
        const found = day.activities.find(a => a.id === activityId);
        if (found) {
          return { activity: found, day };
        }
      }
    }
    return null;
  }

  /**
   * Enrichissement progressif d'une activité existante
   */
  static updateActivity(trip, activityId, updates) {
    const result = ActivityService.findActivity(trip, activityId);
    if (!result) {
      throw new Error(`Activité introuvable avec l'id : ${activityId}`);
    }

    const { activity } = result;

    if (updates.title !== undefined) {
      if (!updates.title || !updates.title.trim()) {
        throw new Error("Le titre de l'activité ne peut pas être vide");
      }
      activity.title = updates.title.trim();
    }

    if (updates.category !== undefined) {
      activity.category = VALID_ACTIVITY_CATEGORIES.includes(updates.category) ? updates.category : 'Autre';
    }

    if (updates.time !== undefined) {
      activity.time = updates.time ? updates.time.trim() : '';
    }

    if (updates.location !== undefined) {
      activity.location = updates.location ? updates.location.trim() : '';
    }

    if (updates.contactIds !== undefined && Array.isArray(updates.contactIds)) {
      activity.contactIds = [...updates.contactIds];
    }

    if (updates.status !== undefined) {
      if (!VALID_ACTIVITY_STATUSES.includes(updates.status)) {
        throw new Error(`Statut d'activité invalide : ${updates.status}`);
      }
      activity.status = updates.status;
    }

    if (updates.notes !== undefined) {
      activity.notes = updates.notes ? updates.notes.trim() : '';
    }

    trip.updatedAt = new Date().toISOString();
    return activity;
  }

  /**
   * Déplace une activité d'une journée à une autre
   */
  static moveActivity(trip, activityId, targetDayId) {
    const result = ActivityService.findActivity(trip, activityId);
    if (!result) {
      throw new Error(`Activité introuvable avec l'id : ${activityId}`);
    }

    const targetDay = trip.days.find(d => d.id === targetDayId || d.dayNumber === Number(targetDayId));
    if (!targetDay) {
      throw new Error(`Journée cible introuvable : ${targetDayId}`);
    }

    const { activity, day: sourceDay } = result;

    // Retrait de la journée source (ou du bac à idées)
    if (sourceDay) {
      sourceDay.activities = sourceDay.activities.filter(a => a.id !== activityId);
    } else {
      trip.ideas = (trip.ideas || []).filter(a => a.id !== activityId);
    }

    // Mise à jour du lien de journée
    activity.dayId = targetDay.id;

    // Ajout à la journée cible
    if (!targetDay.activities) targetDay.activities = [];
    targetDay.activities.push(activity);

    trip.updatedAt = new Date().toISOString();
    return activity;
  }

  /**
   * Supprime une activité
   */
  static deleteActivity(trip, activityId) {
    const result = ActivityService.findActivity(trip, activityId);
    if (!result) {
      throw new Error(`Activité introuvable avec l'id : ${activityId}`);
    }

    const { activity, day } = result;
    if (day) {
      day.activities = day.activities.filter(a => a.id !== activityId);
    } else {
      trip.ideas = (trip.ideas || []).filter(a => a.id !== activityId);
    }
    trip.updatedAt = new Date().toISOString();
    return activity;
  }

  /**
   * Position d'une activité, à mémoriser avant suppression pour pouvoir l'annuler.
   */
  static locateActivity(trip, activityId) {
    const result = ActivityService.findActivity(trip, activityId);
    if (!result) return null;
    const list = result.day ? result.day.activities : trip.ideas;
    return { dayId: result.day ? result.day.id : null, index: list.findIndex(a => a.id === activityId) };
  }

  /**
   * Annule une suppression : l'activité revient telle quelle (identifiant, statut) à sa place.
   */
  static restoreActivity(trip, activity, { dayId = null, index } = {}) {
    if (ActivityService.findActivity(trip, activity.id)) return activity;
    const day = dayId ? trip.days.find(d => d.id === dayId) : null;
    if (day && !day.activities) day.activities = [];
    if (!day && !Array.isArray(trip.ideas)) trip.ideas = [];
    const list = day ? day.activities : trip.ideas;
    list.splice(index ?? list.length, 0, activity);
    trip.updatedAt = new Date().toISOString();
    return activity;
  }

  /**
   * Remet une activité datée dans le bac à idées (ADR-007).
   */
  static unplaceActivity(trip, activityId) {
    const result = ActivityService.findActivity(trip, activityId);
    if (!result) {
      throw new Error(`Activité introuvable avec l'id : ${activityId}`);
    }
    const { activity, day } = result;
    if (!day) return activity;
    day.activities = day.activities.filter(a => a.id !== activityId);
    delete activity.dayId;
    if (!Array.isArray(trip.ideas)) trip.ideas = [];
    trip.ideas.push(activity);
    trip.updatedAt = new Date().toISOString();
    return activity;
  }
}
