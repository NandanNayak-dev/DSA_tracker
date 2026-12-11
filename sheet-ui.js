function placeProgressBesideTopics(){
  const toolbar=document.querySelector('.toolbar');
  const progress=document.querySelector('.tracking-panel');
  const topics=document.querySelector('#topics');
  const note=document.querySelector('.source-note');
  if(!toolbar||!progress||!topics||!note)throw new Error('Tracker layout elements are missing.');
  const layout=document.createElement('div');
  const main=document.createElement('div');
  layout.className='sheet-layout';
  main.className='sheet-main';
  toolbar.before(layout);
  main.append(toolbar,topics,note);
  layout.append(main,progress);
}

function enhanceFilter(select){
  const original=select.closest('.filter-select');
  if(!original)throw new Error('Filter control wrapper is missing for '+select.id+'.');
  const wrapper=document.createElement('div');
  wrapper.className=original.className;
  while(original.firstChild)wrapper.append(original.firstChild);
  original.replaceWith(wrapper);

  select.classList.add('filter-source');
  select.tabIndex=-1;
  select.setAttribute('aria-hidden','true');

  const trigger=document.createElement('button');
  const clear=document.createElement('button');
  const menu=document.createElement('div');
  trigger.className='filter-trigger';
  trigger.type='button';
  trigger.setAttribute('role','combobox');
  trigger.setAttribute('aria-haspopup','listbox');
  trigger.setAttribute('aria-expanded','false');
  trigger.setAttribute('aria-label',select.getAttribute('aria-label')||'Filter');
  clear.className='filter-clear';
  clear.type='button';
  clear.setAttribute('aria-label','Clear difficulty filter');
  clear.title='Clear difficulty filter';
  clear.textContent='×';
  menu.className='filter-menu';
  menu.id=select.id+'Options';
  menu.setAttribute('role','listbox');
  menu.setAttribute('aria-label','Difficulty options');
  trigger.setAttribute('aria-controls',menu.id);

  const options=Array.from(select.options).filter(sourceOption=>sourceOption.value).map((sourceOption,index)=>{
    const option=document.createElement('button');
    const label=document.createElement('span');
    const check=document.createElement('span');
    option.className='filter-option';
    option.type='button';
    option.id=select.id+'Option'+index;
    option.setAttribute('role','option');
    option.tabIndex=-1;
    option.dataset.value=sourceOption.value;
    label.className='filter-option-label '+sourceOption.value.toLowerCase();
    label.textContent=sourceOption.textContent;
    check.className='filter-option-check';
    check.setAttribute('aria-hidden','true');
    check.textContent='✓';
    option.append(label,check);
    menu.append(option);
    return option;
  });

  wrapper.classList.add('difficulty-filter');
  wrapper.append(trigger,clear,menu);
  const selectedIndex=()=>options.findIndex(option=>option.dataset.value===select.value);
  const sync=()=>{
    const index=selectedIndex();
    trigger.textContent=index<0?'Difficulty':options[index].querySelector('.filter-option-label').textContent;
    clear.hidden=index<0;
    options.forEach((option,optionIndex)=>option.setAttribute('aria-selected',String(optionIndex===index)));
  };
  const close=returnFocus=>{
    menu.hidden=true;
    trigger.setAttribute('aria-expanded','false');
    wrapper.classList.remove('is-open');
    if(returnFocus)trigger.focus();
  };
  const open=index=>{
    menu.hidden=false;
    trigger.setAttribute('aria-expanded','true');
    wrapper.classList.add('is-open');
    options[Math.max(0,Math.min(index<0?0:index,options.length-1))].focus();
  };
  const choose=option=>{
    select.value=option.dataset.value;
    sync();
    select.dispatchEvent(new Event('change',{bubbles:true}));
    close(true);
  };
  const reset=()=>{
    select.value='';
    sync();
    select.dispatchEvent(new Event('change',{bubbles:true}));
    close(true);
  };

  menu.hidden=true;
  sync();
  trigger.addEventListener('click',()=>{
    if(menu.hidden)open(selectedIndex());
    else close(false);
  });
  trigger.addEventListener('keydown',event=>{
    if(event.key==='ArrowDown'||event.key==='ArrowUp'||event.key==='Enter'||event.key===' '){
      event.preventDefault();
      open(selectedIndex());
    }
  });
  clear.addEventListener('click',reset);
  menu.addEventListener('keydown',event=>{
    const index=options.indexOf(document.activeElement);
    if(event.key==='ArrowDown'||event.key==='ArrowUp'){
      event.preventDefault();
      options[Math.max(0,Math.min(index+(event.key==='ArrowDown'?1:-1),options.length-1))].focus();
    }else if(event.key==='Home'||event.key==='End'){
      event.preventDefault();
      options[event.key==='Home'?0:options.length-1].focus();
    }else if(event.key==='Enter'||event.key===' '){
      event.preventDefault();
      choose(options[index]);
    }else if(event.key==='Escape'){
      event.preventDefault();
      close(true);
    }else if(event.key==='Tab'){
      close(false);
    }
  });
  menu.addEventListener('click',event=>{
    const option=event.target.closest('[role="option"]');
    if(option)choose(option);
  });
  select.addEventListener('change',sync);
  document.addEventListener('pointerdown',event=>{
    if(!wrapper.contains(event.target)&&!menu.hidden)close(false);
  });
}

placeProgressBesideTopics();
document.querySelectorAll('.filter-select select.filter').forEach(enhanceFilter);
