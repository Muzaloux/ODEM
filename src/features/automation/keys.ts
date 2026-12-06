export const followUpExecutionKey = (at: Date) => {
  const hour = new Date(at);
  hour.setUTCMinutes(0, 0, 0);
  return `follow_up_reminders:${hour.toISOString()}`;
};

export const followUpNotificationKey = (taskId: string, dueAt: Date) =>
  `follow-up:${taskId}:${dueAt.toISOString().slice(0, 10)}`;
