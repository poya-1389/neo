export type Handler = 'text' | 'ipynb' | 'rtf' | 'pdf' | 'docx' | 'sheet' | 'pptx' | 'odf' | 'epub' | 'zip' | 'nbt' | 'gzip' | 'image'
const g = (h: Handler, list: string): [string, Handler][] => list.split(/\s+/).filter(Boolean).map((e) => [e, h])

/** extension → how the file is read. Every entry has a real reader in files.ts. */
export const FORMATS: Record<string, Handler> = Object.fromEntries([
  // plain text, data and config
  ...g('text', 'txt text md markdown mdx rst adoc org log nfo csv tsv psv json jsonl ndjson json5 jsonc geojson xml xsd xsl xslt rss atom kml gpx yaml yml toml ini cfg conf config properties env gitignore gitattributes editorconfig npmrc prettierrc eslintrc babelrc dockerignore srt vtt ass ssa lrc ics vcf diff patch license readme'),
  // programming languages
  ...g('text', 'js mjs cjs jsx ts mts cts tsx py pyw pyi java kt kts scala groovy gradle c h cpp cc cxx hpp hh hxx cs csx fs fsx vb go rs rb php phtml swift m mm dart lua r rmd jl pl pm tcl sh bash zsh fish bat cmd ps1 psm1 psd1 sql psql graphql gql proto thrift tf tfvars hcl nix cmake mk makefile dockerfile asm s zig nim cr ex exs erl hrl hs lhs elm clj cljs cljc edn lisp lsp el scm rkt ml mli v sv vhd vhdl sol vy move cairo cu cl ino pde gd'),
  // web, styles, shaders, game engines, markup
  ...g('text', 'html htm xhtml css scss sass less styl svg vue svelte astro tex ltx bib sty cls glsl hlsl wgsl frag vert gdshader tscn tres'),
  // Minecraft text formats
  ...g('text', 'mcfunction mcmeta lang snbt'),
  // documents and spreadsheets
  ...g('pdf', 'pdf'), ...g('docx', 'docx docm dotx dotm'), ...g('rtf', 'rtf'), ...g('ipynb', 'ipynb'),
  ...g('sheet', 'xlsx xlsm xlsb xltx xls ods'), ...g('pptx', 'pptx pptm ppsx potx'), ...g('odf', 'odt ott odp otp'), ...g('epub', 'epub'),
  // archives and package formats (all ZIP containers)
  ...g('zip', 'zip jar war ear aar apk xpi vsix whl nupkg mcpack mcaddon mcworld mctemplate mrpack sb2 sb3 kmz'),
  // Minecraft binary NBT, gzip
  ...g('nbt', 'nbt dat schem schematic litematic dat_old'), ...g('gzip', 'gz'),
  // images
  ...g('image', 'png jpg jpeg gif webp bmp avif ico')
])
export const FORMAT_COUNT = Object.keys(FORMATS).length
export const ACCEPT = Object.keys(FORMATS).map((e) => '.' + e).join(',') + ',image/*'
