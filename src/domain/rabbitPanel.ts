// Port of the web panel inside the container, also suggested as the local port.
export const rabbitPanelPort = 15672;

const official = /^((?:docker\.io\/)?(?:library\/)?rabbitmq)(?::([\w.-]+))?$/;

// The panel comes in another version of the same image, named before the Linux variant:
// 4-alpine has it in 4-management-alpine. Images from other publishers stay as they are.
export function rabbitImage(image: string, panel: boolean) {
  const [, repo, tag = 'latest'] = official.exec(image.trim()) ?? [];
  if (!repo) return image;
  const parts = tag.split('-').filter((part) => part !== 'management' && part !== 'latest');
  const system = parts.at(-1) === 'alpine' ? parts.splice(-1) : [];
  return repo + ':' + ([...parts, ...(panel ? ['management'] : []), ...system].join('-') || 'latest');
}

export const lacksRabbitPanel = (image: string) => rabbitImage(image, true).trim() !== image.trim();
