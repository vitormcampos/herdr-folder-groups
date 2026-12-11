// Herdr Folder Groups: lista de spaces da sidebar em grupos manuais.
// CRUD de grupos (criar/renomear/excluir, cor por grupo) e atribuição de
// cada space a um grupo (botão de mover na linha do space), persistido em
// shared("herdr-folder-groups.*"). Spaces sem grupo ficam em "Sem grupo".
// No modo rail da sidebar (<160px) vira só quadrados coloridos clicáveis.

import { View, div } from "gpui-kit";
import { v_flex, h_flex, InputState, Input, Scrollbar } from "gpui-base";
import { checking, layout, run, setShared, shared, spaces, theme } from "herdr";
import { t as tr, loadMessages, messagesLoaded } from "./i18n.js";

const GROUPS_KEY = "herdr-folder-groups.groups";
const ASSIGN_KEY = "herdr-folder-groups.assignments";
const PALETTE = ["#e06c75", "#d97706", "#d4a017", "#4caf7d", "#2a9d8f", "#4a90d9", "#9b7ede", "#dd7fb5", "#8a919c"];

function findNode(node, id) {
  if (node?.id === id) return node;
  for (const child of node?.children ?? []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}
const narrowRail = () => (findNode(layout(), "sidebar")?.size?.px ?? Infinity) < 160;
const uid = () => `g-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

export default class HerdrFolderGroups extends View {
  init(_props, cx) {
    this.showCreate = false;
    this.newColorIdx = null;
    this.formError = null;
    this.editingId = null;
    this.editInput = null;
    this.colorForId = null;
    this.confirmDeleteId = null;
    this.pickerForSpace = null;
    this.ungroupedFolded = false;
    this.pressedId = null; this.overId = null;
    // Placeholder do campo de nome só existe depois do load dos textos.
    this.newInput = null;
    if (!checking()) cx.spawn(async (cx) => {
      for (let attempt = 0; attempt < 3 && !messagesLoaded(); attempt++) await loadMessages();
      if (!this.newInput) {
        this.newInput = InputState.new({ placeholder: tr("groupNamePlaceholder") });
        this.newInput.on("submit", (_e, cx2) => this.createGroup(cx2));
      }
      cx.notify();
    });
  }

  groups() { return shared(GROUPS_KEY) ?? []; }
  assignments() { return shared(ASSIGN_KEY) ?? {}; }
  groupOf(spaceId) {
    const gid = this.assignments()[spaceId];
    return this.groups().find((g) => g.id === gid) ?? null;
  }

  btn(id, label, t, onClick, tip, danger = false) {
    return div().id(id).px(6).py(1).rounded(5).border_1().border_color(t.border).text_size(11).flex_none()
      .text_color(danger ? t.ansi1 : t.muted)
      .when(!!tip, (el) => el.tooltip(tip))
      .hover((s) => s.bg(t.hover).text_color(danger ? t.ansi1 : t.foreground))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { cx.stop_propagation(); onClick(cx); })
      .child(label);
  }

  swatches(t, selectedIdx, onPick, prefix) {
    return h_flex().gap(6).children(PALETTE.map((color, i) =>
      div().id(`${prefix}-${i}`).size(20).rounded(10).flex_none().bg(color).cursor_pointer()
        .when(i === selectedIdx, (el) => el.border_2().border_color(t.foreground))
        .when(i !== selectedIdx, (el) => el.border_1().border_color(t.border))
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .on_click((_e, cx) => { cx.stop_propagation(); onPick(i, cx); })
        .child("")));
  }

  createGroup(cx) {
    const name = this.newInput?.value().trim() ?? "";
    const groups = this.groups();
    if (!name) { this.formError = tr("nameRequired"); cx.notify(); return; }
    if (groups.some((g) => g.name.toLowerCase() === name.toLowerCase())) {
      this.formError = tr("duplicateName"); cx.notify(); return;
    }
    const idx = this.newColorIdx ?? (groups.length % PALETTE.length);
    setShared(GROUPS_KEY, [...groups, { id: uid(), name, color: PALETTE[idx], folded: false }]);
    this.newInput?.set_value("");
    this.newColorIdx = null;
    this.formError = null;
    this.showCreate = false;
    cx.notify();
  }

  startRename(group, cx) {
    this.editingId = group.id;
    this.confirmDeleteId = null;
    this.colorForId = null;
    this.editInput = InputState.new({ value: group.name, placeholder: tr("groupNamePlaceholder") });
    this.editInput.on("submit", (_e, cx2) => this.saveRename(cx2));
    cx.timer.after(300, () => this.editInput?.focus());
    cx.notify();
  }

  saveRename(cx) {
    const name = this.editInput?.value().trim() ?? "";
    const groups = this.groups();
    if (!name) { this.formError = tr("nameRequired"); cx.notify(); return; }
    if (groups.some((g) => g.id !== this.editingId && g.name.toLowerCase() === name.toLowerCase())) {
      this.formError = tr("duplicateName"); cx.notify(); return;
    }
    setShared(GROUPS_KEY, groups.map((g) => g.id === this.editingId ? { ...g, name } : g));
    this.editingId = null; this.editInput = null; this.formError = null;
    cx.notify();
  }

  deleteGroup(id, cx) {
    const assign = { ...this.assignments() };
    for (const [spaceId, gid] of Object.entries(assign)) if (gid === id) delete assign[spaceId];
    setShared(GROUPS_KEY, this.groups().filter((g) => g.id !== id));
    setShared(ASSIGN_KEY, assign);
    this.confirmDeleteId = null;
    if (this.pickerForSpace) this.pickerForSpace = null;
    cx.notify();
  }

  assign(spaceId, gid, cx) {
    const assign = { ...this.assignments() };
    if (gid) assign[spaceId] = gid; else delete assign[spaceId];
    setShared(ASSIGN_KEY, assign);
    this.pickerForSpace = null;
    cx.notify();
  }

  setGroupColor(id, color, cx) {
    setShared(GROUPS_KEY, this.groups().map((g) => g.id === id ? { ...g, color } : g));
    this.colorForId = null;
    cx.notify();
  }

  spaceRow(space, t, grouped = false, members = []) {
    const group = this.groupOf(space.id);
    const mark = group
      ? div().size(16).rounded(4).flex_none().bg(group.color)
      : div().size(16).rounded(4).flex_none().justify_center().items_center().flex()
          .child(div().size(7).rounded(4).bg(space.status ? t[space.status] : t.dim));
    const idx = members.findIndex((s) => s.id === space.id);
    const fromIndex = this.pressedId ? members.findIndex((s) => s.id === this.pressedId) : -1;
    const row = h_flex().id(`hfg-space-${space.id}`).h(28).flex_none().pl(grouped ? 30 : 8).pr(8).gap(8).items_center().rounded(7).cursor_pointer().relative()
      .when(space.active, (e) => e.bg(t.selected)).when(!space.active, (e) => e.hover((s) => s.bg(t.hover)))
      .when(this.pressedId === space.id && this.overId !== space.id, (el) => el.opacity(0.5))
      .when(this.pressedId && this.overId === space.id && this.pressedId !== space.id, (el) => el.child(
        div().absolute().left(0).right(0).h(2).bg(t.accent)
          .when(fromIndex < idx, (line) => line.bottom(0))
          .when(fromIndex > idx, (line) => line.top(0)),
      ))
      .on_mouse_down("left", () => { this.pressedId = space.id; this.overId = space.id; })
      .on_mouse_move((_e, cx) => {
        if (!this.pressedId) return;
        const source = members.find((s) => s.id === this.pressedId);
        const over = source && (source.machine ?? null) === (space.machine ?? null) ? space.id : null;
        if (this.overId !== over) { this.overId = over; cx.notify(); }
      })
      .on_mouse_up("left", (_e, cx) => {
        const from = this.pressedId, over = this.overId;
        this.pressedId = null; this.overId = null;
        if (from && over === space.id && from !== space.id) {
          const gi = spaces().findIndex((s) => s.id === space.id);
          if (gi !== -1) run("space.move", { id: from, index: gi + 1 });
        } else if (from === space.id) run("space.select", { id: space.id });
        cx.notify();
      })
      .child(mark)
      .child(div().flex_1().min_w(0).truncate().text_color(space.active ? t.foreground : t.muted).child(space.name))
      .child(this.btn(`hfg-move-${space.id}`, "⇄", t, (cx) => {
        this.pickerForSpace = this.pickerForSpace === space.id ? null : space.id;
        cx.notify();
      }, tr("moveTo")));
    if (this.pickerForSpace !== space.id) return [row];
    const current = group?.id ?? null;
    const choice = (gid, label, color) => h_flex().id(`hfg-pick-${space.id}-${gid ?? "none"}`).h(24).flex_none().px(8).gap(7).items_center().rounded(6).cursor_pointer()
      .when(current === gid, (e) => e.bg(t.selected)).hover((s) => s.bg(t.hover))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click((_e, cx) => { cx.stop_propagation(); this.assign(space.id, gid, cx); })
      .child(color ? div().size(10).rounded(3).flex_none().bg(color) : div().size(10).rounded(3).flex_none().bg(t.dim))
      .child(div().flex_1().min_w(0).truncate().text_size(11.5).child((current === gid ? "✓ " : "") + label));
    const picker = v_flex().id(`hfg-picker-${space.id}`).ml(grouped ? 30 : 2).my(2).p(4).gap(2).rounded(8).bg(t.raised).border_1().border_color(t.border)
      .child(choice(null, tr("ungrouped"), null))
      .children(this.groups().map((g) => choice(g.id, g.name, g.color)));
    return [row, picker];
  }

  groupSection(group, members, t) {
    const out = [];
    if (this.editingId === group.id) {
      out.push(h_flex().id(`hfg-edit-${group.id}`).h(32).flex_none().px(6).gap(6).items_center()
        .child(div().id(`hfg-edit-input-${group.id}`).flex_1().min_w(0).h(26).px(8).flex().items_center().rounded(6).border_1().border_color(t.input).cursor_text()
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .child(this.editInput ? Input.new(this.editInput).h_full().text_size(12).text_color(t.foreground) : div().child(group.name)))
        .child(this.btn(`hfg-edit-save-${group.id}`, tr("save"), t, (cx) => this.saveRename(cx)))
        .child(this.btn(`hfg-edit-cancel-${group.id}`, tr("cancel"), t, (cx) => { this.editingId = null; this.editInput = null; this.formError = null; cx.notify(); })));
    } else {
      out.push(h_flex().id(`hfg-group-${group.id}`).h(30).flex_none().px(8).gap(8).items_center().rounded(7).cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => {
          setShared(GROUPS_KEY, this.groups().map((g) => g.id === group.id ? { ...g, folded: !g.folded } : g));
        })
        .child(div().id(`hfg-color-${group.id}`).size(18).rounded(5).flex_none().bg(group.color).cursor_pointer()
          .tooltip(tr("chooseColor"))
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => { cx.stop_propagation(); this.colorForId = this.colorForId === group.id ? null : group.id; this.confirmDeleteId = null; cx.notify(); }))
        .child(div().flex_1().min_w(0).truncate().font_medium().child(group.name))
        .child(div().text_size(10).text_color(t.dim).child(String(members.length)))
        .child(this.btn(`hfg-rename-${group.id}`, "✎", t, (cx) => this.startRename(group, cx), tr("rename")))
        .child(this.btn(`hfg-delete-${group.id}`, "×", t, (cx) => {
          this.confirmDeleteId = this.confirmDeleteId === group.id ? null : group.id;
          this.colorForId = null; cx.notify();
        }, tr("delete"), true)));
    }
    if (this.colorForId === group.id) {
      out.push(h_flex().id(`hfg-colors-${group.id}`).flex_none().px(8).py(4).gap(6).items_center()
        .child(div().text_size(10).text_color(t.dim).child(tr("chooseColor")))
        .child(this.swatches(t, PALETTE.indexOf(group.color), (i, c) => this.setGroupColor(group.id, PALETTE[i], c), `hfg-swatch-${group.id}`)));
    }
    if (this.confirmDeleteId === group.id) {
      out.push(h_flex().id(`hfg-confirm-${group.id}`).flex_none().px(8).py(6).gap(8).items_center().rounded(7).bg(t.raised)
        .child(div().flex_1().min_w(0).text_size(11.5).child(tr("deleteConfirm")))
        .child(this.btn(`hfg-confirm-yes-${group.id}`, tr("delete"), t, (cx) => this.deleteGroup(group.id, cx), null, true))
        .child(this.btn(`hfg-confirm-no-${group.id}`, tr("cancel"), t, (cx) => { this.confirmDeleteId = null; cx.notify(); })));
    }
    if (!group.folded) {
      for (const space of members) out.push(...this.spaceRow(space, t, true, members));
    }
    return out;
  }

  renderRail(t) {
    return v_flex().id("hfg-root").size_full().min_h(0).overflow_y_scroll().p(6).gap(6).items_center()
      .children(spaces().map((space) => {
        const group = this.groupOf(space.id);
        const cell = div().id(`hfg-rail-${space.id}`).size(28).rounded(7).flex_none().cursor_pointer()
          .bg(group ? group.color : t.raised)
          .tooltip(space.name)
          .hover((s) => s.bg(group ? group.color : t.hover))
          .on_click((_e, cx) => run("space.select", { id: space.id }));
        if (!group) cell.child(div().size_full().justify_center().items_center().flex()
          .child(div().size(8).rounded(4).bg(space.status ? t[space.status] : t.dim)));
        return cell;
      }));
  }

  render() {
    const t = theme();
    if (narrowRail()) return this.renderRail(t);
    const all = spaces();
    const groups = this.groups();
    const byGroup = new Map(groups.map((g) => [g.id, []]));
    const ungrouped = [];
    for (const space of all) {
      const gid = this.assignments()[space.id];
      if (gid && byGroup.has(gid)) byGroup.get(gid).push(space);
      else ungrouped.push(space);
    }
    const effectiveColor = this.newColorIdx ?? (groups.length % PALETTE.length);

    const header = h_flex().h(36).flex_none().px(10).gap(8).items_center()
      .child(div().font_semibold().text_size(12.5).child(tr("title")))
      .child(div().px(5).py(1).rounded(4).border_1().border_color(t.border).text_size(10).text_color(t.muted).child(String(groups.length)))
      .child(div().flex_1())
      .child(this.btn("hfg-new", "+", t, (cx) => {
        this.showCreate = !this.showCreate; this.formError = null;
        if (this.showCreate && this.newInput) cx.timer.after(300, () => this.newInput?.focus());
        cx.notify();
      }, tr("newGroup")));

    const createForm = this.showCreate ? v_flex().id("hfg-create").flex_none().px(10).py(8).gap(7).border_b(1).border_color(t.border)
      .child(div().id("hfg-new-input").h(28).px(8).flex().items_center().rounded(6).border_1().border_color(t.input).cursor_text()
        .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
        .child(this.newInput ? Input.new(this.newInput).h_full().text_size(12).text_color(t.foreground) : div().text_color(t.dim).text_size(12).child(tr("groupNamePlaceholder"))))
      .child(h_flex().gap(6).items_center()
        .child(this.swatches(t, effectiveColor, (i, c) => { this.newColorIdx = i; c.notify(); }, "hfg-new-swatch")))
      .when(!!this.formError, (e) => e.child(div().text_size(11).text_color(t.ansi1).child(this.formError)))
      .children([
        h_flex().gap(6)
          .child(this.btn("hfg-create-yes", tr("create"), t, (cx) => this.createGroup(cx)))
          .child(this.btn("hfg-create-no", tr("cancel"), t, (cx) => { this.showCreate = false; this.formError = null; this.newColorIdx = null; cx.notify(); })),
      ])
      : null;

    const rows = [];
    for (const group of groups) rows.push(...this.groupSection(group, byGroup.get(group.id) ?? [], t));
    if (!groups.length) rows.push(div().id("hfg-empty-groups").px(8).py(6).text_size(11.5).text_color(t.dim).child(tr("noGroups")));
    if (ungrouped.length || !groups.length) {
      rows.push(h_flex().id("hfg-ungrouped-head").h(30).flex_none().px(8).gap(8).items_center().rounded(7).cursor_pointer()
        .hover((s) => s.bg(t.hover))
        .on_click((_e, cx) => { this.ungroupedFolded = !this.ungroupedFolded; cx.notify(); })
        .child(div().size(18).rounded(5).flex_none().border_1().border_color(t.border))
        .child(div().flex_1().min_w(0).truncate().font_medium().child(tr("ungrouped")))
        .child(div().text_size(10).text_color(t.dim).child(String(ungrouped.length))));
      if (!this.ungroupedFolded) for (const space of ungrouped) rows.push(...this.spaceRow(space, t, false, ungrouped));
    }
    if (!all.length) rows.push(div().id("hfg-no-spaces").px(8).py(6).text_size(11.5).text_color(t.dim).child(tr("noSpaces")));

    return v_flex().id("hfg-root").size_full().min_h(0).text_color(t.foreground).text_size(13)
      .child(header)
      .when(!!createForm, (e) => e.child(createForm))
      .child(div().flex_1().min_h(0).relative()
        .child(v_flex().id("hfg-list").absolute().inset_0().overflow_y_scroll().p(6).gap(2).children(rows.filter(Boolean)))
        .child(Scrollbar.vertical("hfg-list").absolute().inset_0()));
  }
}
