<script setup>
/**
 * One class as a hexagonal rosette: a queen cell in the middle, children packed into
 * rings around it.
 *
 * Flat-topped packing, so a cell's six neighbours sit up, up-right, down-right, down,
 * down-left and up-left. A class that does not fill its outermost ring keeps the empty
 * places as dashed cells rather than leaving a gap, so every class reads as the same
 * balanced circle however many children are in it.
 */
const props = defineProps({
  group: { type: Object, required: true },   // { key, name, children: [] }
  cell: { type: Number, default: 96 },       // hex width, point to point
  focused: Boolean,
  busy: Boolean,
  scale: { type: Number, default: 1 },       // the tablet's zoom, already in `cell`
})
const emit = defineEmits(['open', 'quick', 'batch', 'focus'])
const { t: tt } = useLang()

// Axial neighbours, flat-top. Pixel step is 3/4 of a width across, a full height down.
const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]]
const H = computed(() => props.cell * Math.sqrt(3) / 2)
// Text and photos follow the zoom. Big or small is decided on the unzoomed cell, so
// zooming makes everything larger together rather than jumping between two sizes.
const big = computed(() => props.cell / props.scale > 120)
const px = (large, small) => Math.round((big.value ? large : small) * props.scale) + 'px'

function ringOf(k) {
  const out = []
  let q = -k, r = k                                  // start on the down-left spoke
  for (const [dq, dr] of DIRS) {
    for (let s = 0; s < k; s++) { out.push([q, r]); q += dq; r += dr }
  }
  return out
}

/** Rings needed to seat everyone, never fewer than one so the shape is always a ring. */
const rings = computed(() => {
  const n = props.group.children.length
  let k = 1
  while (3 * k * (k + 1) < n) k++
  return k
})

const slots = computed(() => {
  const out = []
  for (let k = 1; k <= rings.value; k++) {
    const cells = ringOf(k).map(([q, r]) => ({
      q, r,
      x: 0.75 * props.cell * q,
      y: H.value * (r + q / 2),
    }))
    // Fill from the top and go clockwise, so a half-full ring looks deliberate.
    cells.sort((a, b) => {
      const ang = (p) => (Math.atan2(p.y, p.x) + Math.PI / 2 + 2 * Math.PI) % (2 * Math.PI)
      return ang(a) - ang(b)
    })
    out.push(...cells)
  }
  return out
})

const placed = computed(() =>
  slots.value.map((s, i) => ({ ...s, child: props.group.children[i] ?? null })))

/** The rosette's own box, with the centre at the middle of it. */
const box = computed(() => ({
  w: 1.5 * props.cell * rings.value + props.cell,
  h: 2 * H.value * rings.value + H.value,
}))

const arrived = computed(() =>
  props.group.children.filter((c) => c.state !== 'NOT_IN' && c.state !== 'ABSENT').length)
const waiting = computed(() => props.group.children.filter((c) => c.state === 'NOT_IN'))

const TINT = {
  IN: 'bg-[#E8F5EF] text-sc-success-700',
  NEED_TEMP: 'bg-sc-honey-100 text-sc-warning-700',
  OUT: 'bg-[#E7F1F4] text-sc-info-700',
  ABSENT: 'bg-sc-n100 text-sc-n500',
  NOT_IN: 'bg-white text-sc-n700',
}
const initials = (n) => String(n || '').trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
</script>

<template>
  <div class="flex flex-col items-center gap-2">
    <div class="relative shrink-0" :style="{ width: box.w + 'px', height: box.h + 'px' }">
      <!-- every cell is positioned from the centre of the box outwards -->
      <div v-for="(p, i) in placed" :key="i"
           class="absolute" :style="{
             width: cell + 'px', height: H + 'px',
             left: `calc(50% + ${p.x}px - ${cell / 2}px)`,
             top: `calc(50% + ${p.y}px - ${H / 2}px)`,
           }">
        <!-- a seat nobody is in yet: dashed, so the circle still closes -->
        <svg v-if="!p.child" :viewBox="`0 0 ${cell} ${H}`" class="w-full h-full">
          <polygon
            :points="`${cell*0.25},1 ${cell*0.75},1 ${cell-1},${H/2} ${cell*0.75},${H-1} ${cell*0.25},${H-1} 1,${H/2}`"
            fill="none" class="stroke-sc-honey" stroke-opacity="0.45" stroke-width="2" stroke-dasharray="5 4" />
        </svg>

        <button v-else type="button"
                class="hc-cell w-full h-full flex flex-col items-center justify-center px-2 leading-tight
                       transition-transform hover:scale-[1.04] focus:outline-none focus-visible:scale-[1.04]"
                :class="[TINT[p.child.state] || TINT.NOT_IN, p.child.is_fever ? 'ring-2 ring-sc-danger-700' : '']"
                :title="p.child.name"
                :aria-label="tt('kiosk.openChild', { name: p.child.nickname })"
                @click="emit('open', p.child)">
          <ChildAvatar :name="p.child.nickname" :file-id="p.child.photo_file_id"
                       :size="Math.round((big ? 36 : 26) * scale)" :ring="p.child.state === 'IN'" />
          <span class="mt-0.5 font-semibold truncate max-w-full"
                :style="{ fontSize: px(13, 11) }">{{ p.child.nickname }}</span>
          <span v-if="p.child.temperature" class="tnum"
                :class="p.child.temp_out_of_range && 'font-bold text-sc-danger-700'"
                :title="p.child.temp_out_of_range ? tt('tempCheck.outOfRange') : undefined"
                :style="{ fontSize: px(12, 10) }">{{ p.child.temp_out_of_range ? '⚠ ' : '' }}{{ p.child.temperature }}°</span>
          <span v-if="p.child.allergies" class="truncate max-w-full text-sc-danger-700"
                :style="{ fontSize: px(11, 9) }"
                :title="p.child.allergies">⚠ {{ p.child.allergies }}</span>
        </button>
      </div>

      <!-- the queen cell: whose class this is, and how many are in -->
      <button type="button"
              class="hc-cell absolute flex flex-col items-center justify-center px-2 leading-tight
                     bg-sc-honey text-sc-ink hover:brightness-105 transition"
              :class="focused ? 'ring-2 ring-sc-orange-700' : ''"
              :style="{
                width: cell + 'px', height: H + 'px',
                left: `calc(50% - ${cell / 2}px)`, top: `calc(50% - ${H / 2}px)`,
              }"
              :aria-label="tt('kiosk.focusClass', { name: group.name || tt('kiosk.noClassroom') })"
              @click="emit('focus', focused ? '' : group.key)">
        <span class="opacity-70" :style="{ fontSize: px(15, 12) }">♛</span>
        <span class="font-brand truncate max-w-full"
              :style="{ fontSize: px(15, 12) }">{{ group.name || tt('kiosk.noClassroom') }}</span>
        <span class="tnum font-semibold" :style="{ fontSize: px(14, 11) }">
          {{ arrived }}/{{ group.children.length }}
        </span>
      </button>
    </div>

    <button v-if="waiting.length" type="button" class="sc-btn-primary h-9 text-[13px]"
            :disabled="busy" @click="emit('batch', group)">
      {{ tt('kiosk.registerClass', { n: waiting.length }) }}
    </button>
    <p v-else class="text-[12px] text-sc-n500">{{ tt('kiosk.allArrived') }}</p>
  </div>
</template>

<style scoped>
/* Flat-topped: flat edges north and south, points east and west. */
.hc-cell {
  clip-path: polygon(25% 0%, 75% 0%, 100% 50%, 75% 100%, 25% 100%, 0% 50%);
}
</style>
