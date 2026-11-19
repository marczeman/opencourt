// The setup form uses the host device's local date, and the name remains editable.
export function defaultSessionName(date=new Date()){
 return `Open play · ${date.toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'})}`;
}
