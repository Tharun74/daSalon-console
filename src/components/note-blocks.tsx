"use client";

import { mergeAttributes, Node, type JSONContent } from "@tiptap/core";
import { NodeViewContent, NodeViewWrapper, ReactNodeViewRenderer } from "@tiptap/react";
import TaskItemExtension from "@tiptap/extension-task-item";

export const ActionItem = TaskItemExtension.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      id: { default: null, parseHTML: el=>el.getAttribute("data-item-id"),renderHTML: attrs=>attrs.id ? {"data-item-id":attrs.id}:{} },
    };
  },
}).configure({nested:true});

export const Callout = Node.create({
  name:"callout",group:"block",content:"block+",defining:true,
  parseHTML() { return [{tag:"div[data-note-callout]"}]; },
  renderHTML({HTMLAttributes}) {return ["div",mergeAttributes(HTMLAttributes,{"data-note-callout":"true",class:"editor-callout"}),0];},
});

function ToggleView() {
  return <NodeViewWrapper><details className="editor-toggle" open><summary contentEditable={false}>Details</summary><NodeViewContent /></details></NodeViewWrapper>;
}
export const NoteToggle=Node.create({
  name:"noteToggle",group:"block",content:"block+",defining:true,
  parseHTML(){return [{tag:"div[data-note-toggle]"}];},
  renderHTML({HTMLAttributes}) {return ["div",mergeAttributes(HTMLAttributes,{"data-note-toggle":"true",class:"editor-toggle"}),0];},
  addNodeView(){return ReactNodeViewRenderer(ToggleView);},
});

export const NoteMention=Node.create({
  name:"noteMention",group:"inline",inline:true,atom:true,
  addAttributes() {return {label:{default:""},value:{default:""},object:{default:"person"}};},
  parseHTML() {return [{tag:"span[data-note-mention]"}];},
  renderHTML({node,HTMLAttributes}) {return ["span",mergeAttributes(HTMLAttributes,{"data-note-mention":node.attrs.object,class:"editor-mention"}),"@"+node.attrs.label];},
  renderText({node}) {return "@"+node.attrs.label;},
});

export function actionIds(body:JSONContent,keepLegacy=false):JSONContent {
  let count=0;
  const known=new Set<string>();
  const visit=(node:JSONContent):JSONContent=>{
    if(node.type==="taskItem"){
      const stored=node.attrs?.id;
      const order=count++;
      const id=stored&&!known.has(stored)?stored:keepLegacy?String(order):crypto.randomUUID();
      known.add(id);
      return {...node,attrs:{...node.attrs,id},content:node.content?.map(visit)};
    }
    return node.content?{...node,content:node.content.map(visit)}:node;
  };
  return visit(body);
}
