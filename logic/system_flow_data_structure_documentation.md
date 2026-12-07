# System Flow & Data Structure Documentation

This document is a structured conversion of the system flowchart covering the **Dashboard**, **Services Number**, **Products & Solution**, and **User Management** modules.

## 1. System Flow Visualization (Mermaid Diagram)

```mermaid
flowchart TD
    %% Node Definitions
    Dashboard["Dashboard"]
    ServicesNum["Services Number"]
    Recog["Recog"]
    NotRecog["Not Recog"]
    ProdSol["Products & Solution"]
    
    ContentProd["<b>Content Products:</b><br/>1. SKU / License<br/>2. Product Name (Initial input & new tab)<br/>3. Description<br/>4. Remove: vendor/principal, linked partner, SLA Target, unit price<br/>5. Status of product (Active / Not Active)"]
    
    ContentSol["<b>Content Solution:</b><br/>1. Solution (Initial input & save category)<br/>2. Category (Sub-category of solution)<br/>3. Description<br/>4. Status of solution (Active, EOL, EOS)"]
    
    TargetProd["<b>Target Products:</b><br/>1. Name Product<br/>2. Years<br/>3. Start date - end date<br/>4. Target of the year - Products<br/>5. Target of the year - Services"]
    
    User["User"]
    UserAttr["<b>User Attributes:</b><br/>1. Roles<br/>2. Product Assigned<br/>3. Team Assigned"]

    %% Relationships & Flow
    ServicesNum <--> Recog
    Recog <--> NotRecog
    Recog <--> Dashboard
    NotRecog --> Dashboard
    
    %% Path from Recog/Not Recog junction to Products & Solution
    Recog --- Junction(( ))
    NotRecog --- Junction
    Junction --> ProdSol

    ProdSol <--> ContentProd
    ProdSol --> ContentSol
    ContentProd <--> TargetProd
    
    TargetProd <--> UserAttr
    User <--> UserAttr
    UserAttr <-->|"Target Product & Services"| Dashboard
```

## 2. Module Details & Field Specifications

### A. Dashboard
* The central monitoring hub connected bidirectionally with the **Recog** status and **User** attributes (carrying *Target Product & Services* data).
* Receives data from the **Not Recog** status.

### B. Services Number & Recognition
The flow for recording service numbers and their recognition statuses:
1. **Services Number** $\leftrightarrow$ **Recog** (Recognized)
2. **Recog** $\leftrightarrow$ **Not Recog** (Not Recognized)
3. Flows from *Recog* and *Not Recog* connect to the **Dashboard** module and forward the flow to the **Products & Solution** module.

### C. Products & Solution
The core module for managing product and solution catalogs, divided into the following sub-sections:

#### 1. Content Products
Connected bidirectionally with *Products & Solution* and *Target Products*.
* **SKU / License**: Unique product code or license.
* **Product Name**: Needs to be input first and created as a new tab for new products (acts as a master record for future use).
* **Description**: Detailed product description.
* **Removed Fields (*Remove*)**: Exclude *vendor/principal*, *linked partner*, *SLA Target*, and *unit price*.
* **Status of Product**: Active status of the product (`Active` / `Not Active`).

#### 2. Content Solution
* **Solution**: Needs to be input first to record the category and can be saved.
* **Category**: Located inside *Solution* to define the specific category of the solution.
* **Description**: Detailed solution description.
* **Status of Solution**: Lifecycle status of the solution (`Active`, `EOL` / *End of Life*, `EOS` / *End of Support*) maintained in a record table.

#### 3. Target Products
Connected bidirectionally with *Content Products* and *User Attributes*.
* **Name Product**: Name of the targeted product.
* **Years**: Applicable target year.
* **Start Date - End Date**: Date range for the target period.
* **Target of the Year - Products**: Annual target value/quantity for the products category.
* **Target of the Year - Services**: Annual target value/quantity for the services category.

### D. User Management
Manages user permissions and assignments directly connected to *Target Products* and the *Dashboard*.
* **Main Entity**: `User`
* **User Details / Attributes**:
  1. **Roles**: User roles or access permissions within the system.
  2. **Product Assigned**: List of products assigned to the user.
  3. **Team Assigned**: The team affiliated with the user.
* **Integration**: Sends and receives **Target Product & Services** data to/from the **Dashboard**.