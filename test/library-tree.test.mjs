import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  addLibraryTab,
  ENTRY_KEY,
  findAncestorInstance,
  findFiber,
  insertAfterSearch,
  isLibraryTabsComponent,
  isSidebarComponent,
  TAB_ID,
} from '../frontend/steam-ui/library-tree.ts';

class SearchBox {
  FocusOnSearch() {}
}
const wrap = (child) => ({ type: 'Boundary', props: { children: child } });
const el = (type, props = {}) => ({ type, props });
const entry = { key: ENTRY_KEY };

test('recognizes the sidebar by its source', () => {
  const sidebar = (e) => (e.r?.current?.FocusOnSearch(), '#GameList_View_ShowAllCollections');
  assert.equal(isSidebarComponent(sidebar), true);
  assert.equal(isSidebarComponent(() => 'FocusOnSearch only'), false);
  assert.equal(isSidebarComponent('not a function'), false);
});

test('puts the entry right after the wrapped search box', () => {
  const header = el('div');
  const search = wrap(el(SearchBox));
  const list = wrap(el('GameList'));
  const children = [header, wrap(el('Filters')), search, false, list];
  assert.equal(insertAfterSearch(children, entry), true);
  assert.deepEqual(children, [header, children[1], search, entry, false, list]);
});

test('adds the entry only once', () => {
  const children = [el(SearchBox)];
  insertAfterSearch(children, entry);
  insertAfterSearch(children, { key: ENTRY_KEY });
  assert.equal(children.length, 2);
});

test('leaves the children alone without a search box', () => {
  const children = [el('div'), wrap(el('GameList'))];
  assert.equal(insertAfterSearch(children, entry), false);
  assert.equal(children.length, 2);
  assert.equal(insertAfterSearch(undefined, entry), false);
});

test('finds fibers depth first and walks up to an instance', () => {
  const root = { name: 'root' };
  const a = { name: 'a', return: root, stateNode: { tag: 'view' } };
  const b = { name: 'b', return: a };
  const c = { name: 'c', return: b };
  root.child = a;
  a.child = b;
  a.sibling = { name: 'a2', return: root };
  b.child = c;
  assert.equal(findFiber(root, (f) => f.name === 'c'), c);
  assert.equal(findFiber(root, (f) => f.name === 'a2'), a.sibling);
  assert.equal(findFiber(root, (f) => f.name === 'missing'), null);
  assert.equal(findAncestorInstance(c, (i) => i.tag === 'view'), a.stateNode);
  assert.equal(findAncestorInstance(c, (i) => i.tag === 'other'), null);
});

test('a long sibling list does not overflow the stack', () => {
  const root = {};
  let prev = null;
  for (let i = 0; i < 100000; i++) {
    const f = { i };
    if (prev) prev.sibling = f;
    else root.child = f;
    prev = f;
  }
  assert.equal(findFiber(root, (f) => f.i === 99999), prev);
});

test('recognizes the Big Picture library tabs by their source', () => {
  const tabs = () => '$.SetLastLibraryTab(o); belowHeaderTabsContent; canBeHeaderBackground';
  assert.equal(isLibraryTabsComponent(tabs), true);
  assert.equal(isLibraryTabsComponent(() => 'SetLastLibraryTab only'), false);
  // The two checks keep separate caches.
  assert.equal(isSidebarComponent(tabs), false);
});

test('adds our tab after Steam\'s tabs without changing their list', () => {
  const steamTabs = [{ id: 'AllGames' }, { id: 'Collections' }];
  const props = { tabs: steamTabs, activeTab: 'AllGames', belowHeaderTabsContent: 'pills', showSortingContextMenu: () => {} };
  assert.equal(addLibraryTab(props, { id: TAB_ID }, 'AllGames'), true);
  assert.deepEqual(props.tabs.map((t) => t.id), ['AllGames', 'Collections', TAB_ID]);
  assert.equal(steamTabs.length, 2);
  assert.equal(props.activeTab, 'AllGames');
  assert.equal(props.belowHeaderTabsContent, 'pills');
  addLibraryTab(props, { id: TAB_ID }, 'AllGames');
  assert.equal(props.tabs.length, 3);
});

test('selects our tab when it was asked for, without game tab controls', () => {
  // Steam has already fallen back to its first tab, since it doesn't know ours.
  const props = { tabs: [{ id: 'AllGames' }], activeTab: 'AllGames', belowHeaderTabsContent: 'pills',
    eSortBy: 1, showSortingContextMenu: () => {}, showFilterDialogForCollection: () => {} };
  addLibraryTab(props, { id: TAB_ID }, TAB_ID);
  assert.equal(props.activeTab, TAB_ID);
  assert.equal(props.belowHeaderTabsContent, null);
  assert.equal(props.eSortBy, undefined);
  assert.equal(props.showSortingContextMenu, undefined);
  assert.equal(props.showFilterDialogForCollection, undefined);
  assert.equal(addLibraryTab({}, { id: TAB_ID }, TAB_ID), false);
});
