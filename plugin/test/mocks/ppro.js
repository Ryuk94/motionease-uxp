// Mock of the Premiere Pro `ppro` host module.
// Builds an in-memory project/sequence so importClip() can be exercised.

function makeProject({ withSequence = true, mediaPath = null } = {}) {
  const insertedClips = [];
  const children = { numItems: 0, _items: [] };

  const project = {
    importFiles: jest.fn(async (paths) => {
      // Simulate the imported clip appearing in the root bin.
      paths.forEach((p) => {
        const item = { getMediaPath: () => p, name: p };
        children._items.push(item);
        children.numItems = children._items.length;
      });
      return true;
    }),
    getInsertionBin: jest.fn(() => ({ name: 'root' })),
    rootItem: {
      get children() {
        return {
          numItems: children.numItems,
          0: children._items[0],
          ...children._items,
        };
      },
    },
    activeSequence: withSequence
      ? {
          getPlayerPosition: () => ({ seconds: 3.5 }),
          videoTracks: [
            {
              insertClip: jest.fn((item, at) => {
                insertedClips.push({ item, at });
              }),
            },
          ],
        }
      : null,
  };

  return { project, insertedClips };
}

const { project } = makeProject();

module.exports = {
  app: { project },
  __makeProject: makeProject,
};
