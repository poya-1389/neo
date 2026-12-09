// Which animation (file in /public/lottie) is used where. Change a number here to swap an animation.
export const MIRA = {
  welcome: '001',   // faceless blob — home screen
  thinking: '002',  // blob with thought bubble — assistant is processing a message
  image: '003',     // image icon — image attachment being processed
  video: '004',     // play icon — (not used yet: the app has no video processing)
  voice: '005',     // sound bars — voice input is listening
  network: '006'    // globe — connecting to the server / loading models
} as const
export type MiraName = keyof typeof MIRA
