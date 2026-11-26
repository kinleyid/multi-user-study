
jatos.onLoad(function() {
    // create callback for when shared data is updated
    jatos.onBatchSession(update_admin_screen);
    // initialize "admin" field of shared data
    // this field is used to store data that is not specific to any one participant
    // for example, the current phase of the experiment or an array of all narratives
    var admin_json = jatos.batchSession.get('admin');
    if (admin_json == undefined) {
        // admin is logging on for first time
        set_expt_phase('pre');
    } else {
        // admin reloaded page
        update_admin_screen();
    }
});

function set_button_availability() {
    var expt_phase = get_expt_phase();
    if (expt_phase == 'pre') {
        // Can begin writing, that's it
        document.getElementById('begin-writing-button').disabled = false;
    } else if (expt_phase == 'writing') {
        // Can no longer begin writing
        document.getElementById('begin-writing-button').disabled = true;
        // Can collect narratives
        document.getElementById('collect-narratives-button').disabled = false;
        // Can generate allocation?
        var shared_data = jatos.batchSession.getAll();
        if (shared_data['admin']['narratives']) {
            document.getElementById('generate-allocation-button').disabled = false;
            if (shared_data['admin']['allocation']) {
                document.getElementById('begin-rating-button').disabled = false;
            }
        }
        if (shared_data['admin']['allocation']) {
            document.getElementById('download-allocation-button').disabled = false;
        }
    } else if (expt_phase == 'rating') {
        // Disable most
        document.getElementById('begin-rating-button').disabled = true;
        document.getElementById('collect-narratives-button').disabled = true;
        document.getElementById('generate-allocation-button').disabled = true;
        document.getElementById('upload-allocation-input').disabled = true;
        // Can still download allocation
        document.getElementById('download-allocation-button').disabled = false;
    }
}

function set_expt_phase(expt_phase) {
    // set expt_phase variable, which is shared across the batch
    var shared_data = jatos.batchSession.getAll();
    var admin_data = shared_data['admin'] || {}; // admin may be logging on for first time
    admin_data['expt_phase'] = expt_phase;    
    update_batch_data_retry('/admin', admin_data);
    // add msg to admin msg center
    var msg;
    if (expt_phase == 'pre') {
        msg = 'The experiment is in a pre- phase. Participants will be unable to begin the study until you click "Begin writing". As participants open the link, their info will be displayed in the table below.';
    } else if (expt_phase == 'writing') {
        msg = 'The writing phase has begun. Info about the progress will appear below. Click "Begin ratings" to begin the rating phase.';
    } else if (expt_phase == 'rating') {
        msg = 'The ratings phase has begun. Participants can no longer edit their writing.';
    }
    add_admin_msg(msg);
}

function collect_narratives() {
    // gather narratives and put them in admin/narratives
    var shared_data = jatos.batchSession.getAll();
    var admin_data = shared_data['admin'];
    var all_narratives = [];
    var id;
    for (id in shared_data) {
        if (id != 'admin') {
            // Get "scratch" field, which contains jsPsych's data array
            ptpt_scratch = JSON.parse(shared_data[id]['scratch']);
            var narratives = parse_narrative_data(ptpt_scratch);
            all_narratives = all_narratives.concat(narratives);
        }
    }
    admin_data['narratives'] = all_narratives;
    update_batch_data_retry('/admin', admin_data);
    // now an allocation of narratives to raters can be generated
    document.getElementById('generate-allocation-button').disabled = false;
    add_admin_msg(all_narratives.length + ' narratives collected. These can be used to generate an allocation, or you can upload a previously generated one.');
    if (admin_data['allocation']) {
        document.getElementById('begin-rating-button').disabled = false;
    }
}

function add_admin_msg(msg) {
    var admin_info = document.getElementById('admin-info');
    admin_info.innerHTML = '<p style="background-color: lightgray">' + msg + '</p>' + admin_info.innerHTML;
}

function fill_info() {
    var admin_info = document.getElementById('admin-info');
    var expt_phase = get_expt_phase();
    if (expt_phase == 'pre') {
        admin_info.innerText = 'The experiment is in a pre- phase. Participants will be unable to begin the study until you click "Begin writing". As participants open the link, their info will be displayed in the table below.';
    } else if (expt_phase == 'writing') {
        admin_info.innerText = 'The writing phase has begun. Info about the progress will appear below. Once participants have completed this phase, you can collect their narratives and allocate them to raters.';
    } else if (expt_phase == 'rating') {
        admin_info.innerText = 'The ratings phase has begun. Participants can no longer edit their writing.';
    }
}

function update_table() {
    // Clear table
    var tbody = document.getElementById('info-table-body');
    tbody.innerHTML = '';
    // Display will depend on phase of experiment
    var expt_phase = get_expt_phase();
    // Update table
    var data = jatos.batchSession.getAll();
    var id, row, ptpt_data;
    for (id in data) {
        if (id != 'admin') {
            // Get data for current participant (null by default)
            ptpt_data = JSON.parse(data[id]['scratch']);
            var row = tbody.insertRow();
            // Show participant
            row.insertCell(0).textContent = id;
            // Show writing progress
            row.insertCell(1).textContent = get_progress_txt('writing', ptpt_data);
            // Show rating progress
            row.insertCell(2).textContent = get_progress_txt('rating', ptpt_data);
        }
    }
}

function get_progress_txt(phase, data) {
    var progress_txt;
    if (data == null) {
        progress_txt = '[no data]';
    } else {
        progress = data[phase + '_progress'];
        if (progress == null) {
            progress_txt = '[no data]';
        } else {
            // progress_txt = Math.round(data.progress.percent_complete) + '%';
            progress_txt = 'trial ' + progress.current_trial_global + '; ' + (progress.percent_complete == 100 ? 'done!' : ' ');
        }
    }        
    return progress_txt;
}

function update_admin_screen() {
    set_button_availability();
    // fill_info();
    update_table();
}

function obj_array_to_csv(obj_array) {
    var csv = '';
    var colnames = [];
    for (k in obj_array[0]) {
        colnames.push(k);
    }
    csv += colnames.toString() + '\n';
    var ri, ci, col, row;
    for (ri = 0; ri < obj_array.length; ri++) {
        row = [];
        for (ci = 0; ci < colnames.length; ci++) {
            col = colnames[ci];
            row.push(obj_array[ri][col]);
        }
        csv += row.toString() + '\n'
    }
}

function get_narratives_to_rate(id) {
    // Note id is the ID of the person who will do the rating
    var shared_data = jatos.batchSession.getAll();
    var all_narratives = shared_data['admin']['narratives'];
    var allocation_mode = get_input_param('rating_allocation_mode') || 'all-others';
    if (allocation_mode == 'all') {
        var allocated_narratives = all_narratives;
    } else if (allocation_mode == 'all-others') {
        // Filter to remove own narratives
        var allocated_narratives = [];
        var i, cand_narr;
        for (i = 0; i < all_narratives.length; i++) {
            cand_narr = all_narratives[i];
            if (cand_narr['writer'] != id) {
                allocated_narratives.push(cand_narr);
            }
        }
    } else if (allocation_mode == 'opponents') {
        // Filter to remove narratives from other participants who agree
        var own_perspective = shared_data[id]['perspective'];
        var allocated_narratives = [];
        var i, cand_narr;
        for (i = 0; i < all_narratives.length; i++) {
            cand_narr = all_narratives[i];
            writer_perspective = shared_data[cand_narr['writer']]['perspective']
            if (writer_perspective != own_perspective) {
                allocated_narratives.push(cand_narr);
            }
        }
    } else if (allocation_mode == 'allies') {
        // Filter to remove narratives from other participants who agree
        var own_perspective = shared_data[id]['perspective'];
        var allocated_narratives = [];
        var i, cand_narr;
        for (i = 0; i < all_narratives.length; i++) {
            cand_narr = all_narratives[i];
            writer_perspective = shared_data[cand_narr['writer']]['perspective']
            if (writer_perspective == own_perspective) {
                allocated_narratives.push(cand_narr);
            }
        }
    } else if (allocation_mode == 'min-per-combo') {
        // For each combination of narrative's expressed view and writer's held view,
        // randomly select some minimum number to be rated
        var allocated_narratives = [];
        var min_per_combo = get_input_param('min_per_combo');
        var perspectives = get_input_param('perspectives');
        var i, j, k, narrative_perspective, writer_perspective;
        for (i = 0; i < perspectives.length; i++) {
            narrative_perspective = perspectives[i];
            for (j = 0; j < perspectives.length; j++) {
                writer_perspective = perspectives[j];
                // Get candidate narratives
                var candidate_narratives = [];
                var narrative, writer;
                for (k = 0; k < all_narratives.length; k++) {
                    narrative = all_narratives[k];
                    // Does this narrative express the right perspective for the current combo?
                    if (narrative['perspective'] == narrative_perspective) {
                        // Is the narrative's writer not the rater?
                        writer = narrative['writer'];
                        if (writer != id) {
                            // Is the writer's perspective right for the current combo?
                            if (shared_data[writer]['perspective'] == writer_perspective) {
                                candidate_narratives.push(narrative)
                            }
                        }
                    }
                }
                // Sample from candidate narratives
                var sample = sampleWithoutReplacement(candidate_narratives, min_per_combo);
                allocated_narratives = allocated_narratives.concat(sample);
            }
        }
    }
    // Shuffle
    allocated_narratives = shuffle(allocated_narratives);
    var output = [];
    var i;
    for (i = 0; i < allocated_narratives.length; i++) {
        output.push(allocated_narratives[i]['id'])
    }
    return output;
}

function set_allocation(allocation) {
    var admin_data = jatos.batchSession.get('admin');
    admin_data['allocation'] = allocation;
    update_batch_data_retry('/admin', admin_data);
    document.getElementById('download-allocation-button').disabled = false;
    if (admin_data['narratives']) {
        document.getElementById('begin-rating-button').disabled = false;
    }
    var allocation_text = JSON.stringify(allocation);
}

function generate_allocation() {
    // Get participant IDs
    var shared_data = jatos.batchSession.getAll();
    var admin_data = shared_data['admin'];
    var allocation = {};
    var id;
    for (id in shared_data) {
        if (id != 'admin') {
            allocation[id] = get_narratives_to_rate(id);
        }
    }
    set_allocation(allocation);
    msg = 'Allocation generated. ' + 
        'Allocation set to <span style="font-family: monospace;">' + JSON.stringify(allocation) + '</span>.' +
        'The rating phase can begin.';
    add_admin_msg(msg);
    return true;
}

function download_allocation() {
    var admin_data = jatos.batchSession.get('admin');
    var allocation = admin_data['allocation'];
    var json_string = JSON.stringify(allocation);
    const blob = new Blob([json_string], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = 'allocation.json';
    document.body.appendChild(link);
    link.click();

    // Clean up
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

document.getElementById("upload-allocation-input").addEventListener("change", async (event) => {
  var file = event.target.files[0];
  if (!file) return;

  try {
    var text = await file.text();
    var allocation = JSON.parse(text);
    var msg = 'Setting allocation from file <span style="font-family: monospace;">' + file.name + '</span>. ' + 
        'Allocation set to <span style="font-family: monospace;">' + JSON.stringify(allocation) + '</span>.' +
        'The rating phase can begin as long as the narratives have been collected.';
    set_allocation(allocation);
    add_admin_msg(msg);
  } catch (err) {
    console.error("Invalid JSON file:", err);
    alert("That file isn't valid JSON.");
  }
});
